import { supportTaskRepo } from './repos/support-task.repo';
import prisma from '../../infra/prisma';
import { AppError } from '../../middlewares/errorHandler';
import { getWorkspaceAIRuntime } from '../workspace/workspace.service';
import { aiService } from '../ai/ai.service';
import type {
    CreateTaskInput,
    UpdateTaskInput,
    TaskFilterOptions,
    TaskStats,
    ShiftSummaryResult,
    TaskCategory,
    TaskPriority,
} from './support-task.types';

export const supportTaskService = {
    async listTasks(workspaceId: string, filters: TaskFilterOptions = {}) {
        return supportTaskRepo.findByWorkspace(workspaceId, filters);
    },

    async getStats(workspaceId: string): Promise<TaskStats> {
        return supportTaskRepo.getStats(workspaceId);
    },

    async getTaskById(workspaceId: string, id: string) {
        const task = await supportTaskRepo.findById(id);
        if (!task || task.workspaceId !== workspaceId) {
            throw new AppError('Công việc không tồn tại', 404, 'TASK_NOT_FOUND');
        }
        return task;
    },

    async createTask(workspaceId: string, input: Omit<CreateTaskInput, 'workspaceId'>) {
        if (!input.title || !input.title.trim()) {
            throw new AppError('Tiêu đề công việc là bắt buộc', 400, 'TITLE_REQUIRED');
        }
        return supportTaskRepo.create({
            ...input,
            workspaceId,
        });
    },

    async updateTask(workspaceId: string, id: string, input: UpdateTaskInput) {
        const existing = await supportTaskRepo.findById(id);
        if (!existing || existing.workspaceId !== workspaceId) {
            throw new AppError('Công việc không tồn tại', 404, 'TASK_NOT_FOUND');
        }
        return supportTaskRepo.update(id, input);
    },

    async deleteTask(workspaceId: string, id: string) {
        const existing = await supportTaskRepo.findById(id);
        if (!existing || existing.workspaceId !== workspaceId) {
            throw new AppError('Công việc không tồn tại', 404, 'TASK_NOT_FOUND');
        }
        return supportTaskRepo.remove(id);
    },

    /**
     * AI Issue Extractor: Analyzes a conversation and extracts/updates a SupportTask
     */
    async extractTaskFromConversation(workspaceId: string, conversationId: string) {
        const conv = await prisma.conversation.findUnique({
            where: { id: conversationId },
            include: {
                messages: {
                    take: 20,
                    orderBy: { createdAt: 'desc' },
                },
            },
        });

        if (!conv || conv.workspaceId !== workspaceId) {
            return null;
        }

        const msgs = [...conv.messages].reverse();
        if (msgs.length === 0) return null;

        const customerName = (conv.visitorInfo as any)?.name || (conv.visitorInfo as any)?.phone || conv.visitorId;
        const channel = conv.channel || 'website';
        const rawHistory = msgs.map(m => `[${m.senderType}]: ${m.content}`).join('\n');

        // Check if there is an active problem or request from customer
        let taskTitle = '';
        let taskDesc = '';
        let category: TaskCategory = 'general';
        let priority: TaskPriority = 'medium';
        let suggestedAction = '';

        // Try AI extraction if runtime is enabled
        try {
            const runtime = await getWorkspaceAIRuntime(workspaceId);
            if (runtime.enabled && runtime.provider !== 'disabled') {
                const systemPrompt = `Bạn là chuyên gia phân tích hội thoại CSKH. Hãy đọc lịch sử chat giữa khách hàng và bot/agent, xác định xem khách hàng có vấn đề tồn đọng hoặc yêu cầu nào cần nhân viên xử lý không.
Nếu CÓ, hãy trả về DUY NHẤT một JSON theo cấu trúc:
{
  "hasIssue": true,
  "title": "Tóm tắt ngắn gọn vấn đề (tối đa 12 từ)",
  "description": "Chi tiết yêu cầu của khách và dữ kiện (IP, mã đơn, gói dịch vụ...)",
  "category": "technical" | "sales" | "billing" | "inquiry" | "complaint" | "general",
  "priority": "urgent" | "high" | "medium" | "low",
  "suggestedAction": "Hành động cụ thể gợi ý cho nhân viên CSKH xử lý"
}
Nếu KHÔNG có vấn đề gì cần xử lý (chỉ chào hỏi vu vơ, bot đã trả lời xong thỏa mãn, hoặc khách đã nói cảm ơn/xong), trả về:
{ "hasIssue": false }
Tuyệt đối không giải thích thêm, chỉ trả về JSON hợp lệ.`;

                const aiRes = await aiService.completeRuntime(
                    { baseUrl: runtime.baseUrl, apiKey: runtime.apiKey, timeoutMs: 15000 },
                    {
                        model: runtime.model || 'qwen2.5:14b',
                        messages: [
                            { role: 'system', content: systemPrompt },
                            { role: 'user', content: `Lịch sử hội thoại:\n${rawHistory}` },
                        ],
                        max_tokens: 400,
                        temperature: 0.2,
                    }
                );

                const replyText = aiRes.choices?.[0]?.message?.content?.trim() || '';
                const jsonMatch = replyText.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const parsed = JSON.parse(jsonMatch[0]);
                    if (parsed.hasIssue && parsed.title) {
                        taskTitle = parsed.title;
                        taskDesc = parsed.description || '';
                        category = parsed.category || 'general';
                        priority = parsed.priority || 'medium';
                        suggestedAction = parsed.suggestedAction || '';
                    } else if (parsed.hasIssue === false) {
                        // No issue detected
                        return null;
                    }
                }
            }
        } catch (aiErr) {
            console.warn('[SupportTask] AI extraction fallback to heuristics:', aiErr);
        }

        // Heuristic fallback if AI didn't produce a title
        if (!taskTitle) {
            const lastVisitorMsg = [...msgs].reverse().find(m => m.senderType === 'visitor')?.content || '';
            const lower = lastVisitorMsg.toLowerCase();

            if (lower.includes('lỗi') || lower.includes('ssh') || lower.includes('vps') || lower.includes('không vào được')) {
                category = 'technical';
                priority = 'urgent';
                taskTitle = `[Kỹ thuật] Khách cần hỗ trợ: ${lastVisitorMsg.slice(0, 50)}`;
                suggestedAction = 'Kiểm tra IP/server và phản hồi khách hàng';
            } else if (lower.includes('mua') || lower.includes('giá') || lower.includes('tiktok') || lower.includes('gemini') || lower.includes('follow')) {
                category = 'sales';
                priority = 'high';
                taskTitle = `[Tư vấn] Yêu cầu mua dịch vụ: ${lastVisitorMsg.slice(0, 50)}`;
                suggestedAction = 'Gửi báo giá và hướng dẫn thanh toán/kích hoạt';
            } else if (lower.includes('thanh toán') || lower.includes('thẻ') || lower.includes('từ chối') || lower.includes('chuyển khoản')) {
                category = 'billing';
                priority = 'high';
                taskTitle = `[Thanh toán] Vấn đề thanh toán đơn hàng: ${lastVisitorMsg.slice(0, 50)}`;
                suggestedAction = 'Kiểm tra giao dịch ngân hàng / gửi QR ACB';
            } else if (lastVisitorMsg.length > 5) {
                category = 'inquiry';
                priority = 'medium';
                taskTitle = `[Hỏi đáp] ${lastVisitorMsg.slice(0, 60)}`;
                suggestedAction = 'Kiểm tra nội dung chat và phản hồi khách';
            } else {
                return null;
            }
            taskDesc = lastVisitorMsg;
        }

        // Check if there is an existing open task for this conversation
        const existingOpen = await supportTaskRepo.findOpenByConversation(workspaceId, conversationId);
        if (existingOpen) {
            const updated = await supportTaskRepo.update(existingOpen.id, {
                title: taskTitle,
                description: taskDesc || existingOpen.description || '',
                category,
                priority,
                suggestedAction,
            });
            try {
                const { emitToWorkspace } = await import('../../infra/socket');
                emitToWorkspace(workspaceId, 'support-task:updated', updated);
            } catch {}
            return updated;
        }

        // Create new task
        const created = await supportTaskRepo.create({
            workspaceId,
            conversationId,
            title: taskTitle,
            description: taskDesc,
            customerName,
            channel,
            category,
            priority,
            status: 'todo',
            suggestedAction,
            createdByType: 'ai',
        });
        try {
            const { emitToWorkspace } = await import('../../infra/socket');
            emitToWorkspace(workspaceId, 'support-task:created', created);
        } catch {}
        return created;
    },

    /**
     * Generate Shift Summary Report for CSKH handover
     */
    async generateShiftSummary(workspaceId: string): Promise<ShiftSummaryResult> {
        const tasks = await prisma.supportTask.findMany({
            where: {
                workspaceId,
                status: { in: ['todo', 'in_progress'] },
            },
            orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
        });

        const byCategory: Record<string, number> = {};
        let urgentCount = 0;

        for (const t of tasks) {
            byCategory[t.category] = (byCategory[t.category] || 0) + 1;
            if (t.priority === 'urgent' || t.priority === 'high') {
                urgentCount++;
            }
        }

        let summaryMarkdown = `### 📋 Báo cáo Tổng hợp Công việc CSKH Cần Xử lý\n\n`;
        summaryMarkdown += `* **Tổng số việc đang tồn**: **${tasks.length}** việc\n`;
        summaryMarkdown += `* **Việc ưu tiên cao / Khẩn cấp**: **${urgentCount}** việc\n`;
        summaryMarkdown += `* **Phân loại**:\n`;
        for (const [cat, count] of Object.entries(byCategory)) {
            const catName = cat === 'technical' ? 'Kỹ thuật / Lỗi' : cat === 'sales' ? 'Tư vấn bán hàng' : cat === 'billing' ? 'Thanh toán' : cat === 'complaint' ? 'Khiếu nại' : 'Hỏi đáp chung';
            summaryMarkdown += `  - ${catName}: **${count}** việc\n`;
        }

        if (tasks.length > 0) {
            summaryMarkdown += `\n#### ⚡ Danh sách việc cần ưu tiên xử lý trước:\n`;
            for (let i = 0; i < Math.min(10, tasks.length); i++) {
                const t = tasks[i];
                const priorityBadge = t.priority === 'urgent' ? '🔴 KHẨN CẤP' : t.priority === 'high' ? '🟡 CAO' : '🔵 BÌNH THƯỜNG';
                summaryMarkdown += `${i + 1}. **${t.title}** (${priorityBadge} · *${t.customerName}* - ${t.channel.toUpperCase()})\n`;
                if (t.suggestedAction) {
                    summaryMarkdown += `   👉 *Gợi ý hành động:* ${t.suggestedAction}\n`;
                }
            }
        } else {
            summaryMarkdown += `\n🎉 Hiện tại không có công việc nào tồn đọng. Tất cả khách hàng đã được hỗ trợ chu đáo!\n`;
        }

        return {
            summaryMarkdown,
            totalOpenTasks: tasks.length,
            urgentCount,
            byCategory,
            generatedAt: new Date().toISOString(),
        };
    },
};
