import prisma from '../../infra/prisma';
import { getWorkspaceAIRuntime } from '../workspace/workspace.service';
import { aiService } from '../ai/ai.service';

export interface MinedKnowledgeItem {
    product: string;
    question: string;
    answer: string;
    keywords: string[];
    confidence?: number;
}

export interface MineHistoryResult {
    conversationsScanned: number;
    dialoguesAnalyzed: number;
    entriesExtracted: number;
    entriesSaved: number;
    items: MinedKnowledgeItem[];
}

export const knowledgeMinerService = {
    /**
     * Tự động quét lịch sử hội thoại có câu trả lời của Admin/Agent và trích xuất tri thức Q&A
     * Sử dụng cơ chế chunking (batch 4 hội thoại / lần) để tránh quá tải/timeout LLM
     */
    async mineFromChatHistory(workspaceId: string, limitConvs = 40): Promise<MineHistoryResult> {
        // 1. Lấy các hội thoại gần đây
        const conversations = await prisma.conversation.findMany({
            where: { workspaceId },
            take: limitConvs,
            orderBy: { lastMessageAt: 'desc' },
            include: {
                messages: {
                    where: { isDeleted: false, isInternal: false },
                    orderBy: { createdAt: 'asc' },
                    take: 30,
                },
            },
        });

        // 2. Lọc các cuộc trò chuyện có cả tin nhắn của Khách và Agent
        const eligibleConvs = conversations.filter(c => {
            const hasVisitor = c.messages.some(m => m.senderType === 'visitor' && m.content && m.content.trim().length > 2);
            const hasAgent = c.messages.some(m => m.senderType === 'agent' && m.content && m.content.trim().length > 2);
            return hasVisitor && hasAgent && c.messages.length >= 2;
        });

        if (eligibleConvs.length === 0) {
            return {
                conversationsScanned: conversations.length,
                dialoguesAnalyzed: 0,
                entriesExtracted: 0,
                entriesSaved: 0,
                items: [],
            };
        }

        const runtime = await getWorkspaceAIRuntime(workspaceId);
        const BATCH_SIZE = 3;
        const allExtractedItems: MinedKnowledgeItem[] = [];

        // 3. Xử lý từng lô nhỏ (Batch)
        const totalBatches = Math.ceil(eligibleConvs.length / BATCH_SIZE);
        for (let i = 0; i < eligibleConvs.length; i += BATCH_SIZE) {
            const batchNum = Math.floor(i / BATCH_SIZE) + 1;
            console.log(`[KnowledgeMiner] Đang phân tích Lô ${batchNum}/${totalBatches} (${Math.min(i + BATCH_SIZE, eligibleConvs.length)}/${eligibleConvs.length} hội thoại)...`);
            const batch = eligibleConvs.slice(i, i + BATCH_SIZE);
            const transcripts = batch.map((c, idx) => {
                const lines = c.messages
                    .filter(m => m.content && m.content.trim().length > 0)
                    .map(m => `[${m.senderType === 'visitor' ? 'Khách' : 'CSKH'}] ${m.content.trim()}`)
                    .join('\n');
                return `--- Hội thoại #${i + idx + 1} (${c.channel || 'zalo'}) ---\n${lines}`;
            }).join('\n\n');

            const prompt = `Dưới đây là các đoạn hội thoại thực tế giữa Khách hàng và CSKH:
${transcripts}

Hãy phân tích và trích xuất các cặp Hỏi - Đáp (Q&A) CHẤT LƯỢNG CAO, có giá trị tái sử dụng cho Bot tư vấn (báo giá, hướng dẫn sử dụng, xử lý lỗi kỹ thuật, chính sách bảo hành, quy trình nạp tiền/kích hoạt...).

Yêu cầu:
1. Bỏ qua các câu chào hỏi xã giao vô nghĩa ("alo", "chao b", "hi", "dc ch").
2. Đúc kết câu hỏi của khách thành câu hỏi rõ ràng, dễ hiểu.
3. Câu trả lời của CSKH phải chính xác và đúng với giải pháp CSKH đã cung cấp.
4. Gán "product": Tên sản phẩm/dịch vụ (vd: "TikTok", "Gemini Pro 5TB", "VPS Hosting", "ChatGPT Plus", "Tiếng Trung HSK", "Thanh toán").
5. Trả về JSON ARRAY DUY NHẤT:
[
  {
    "product": "Tên sản phẩm",
    "question": "Câu hỏi",
    "answer": "Câu trả lời",
    "keywords": ["từ khóa 1", "từ khóa 2"]
  }
]
Nếu không có cặp Q&A giá trị nào, trả về: []`;

            try {
                const aiRes = await aiService.completeRuntime(
                    { baseUrl: runtime.baseUrl, apiKey: runtime.apiKey, timeoutMs: 40000 },
                    {
                        model: runtime.model || 'qwen2.5:14b',
                        messages: [
                            { role: 'system', content: 'Bạn là chuyên gia trích xuất tri thức Q&A cho chatbot CSKH. CHỈ TRẢ VỀ JSON ARRAY HỢP LỆ, KHÔNG GIẢI THÍCH THÊM.' },
                            { role: 'user', content: prompt },
                        ],
                        max_tokens: 600,
                        temperature: 0.2,
                    }
                );

                const content = aiRes.choices?.[0]?.message?.content?.trim() || '';
                const jsonMatch = content.match(/\[[\s\S]*\]/);
                if (jsonMatch) {
                    const parsed = JSON.parse(jsonMatch[0]);
                    if (Array.isArray(parsed)) {
                        console.log(`  -> Lô ${batchNum}: Tìm thấy ${parsed.length} cặp Q&A`);
                        allExtractedItems.push(...parsed);
                    }
                }
            } catch (err: any) {
                console.warn(`[KnowledgeMiner] Lô ${batchNum} cảnh báo:`, err.message || err);
            }
        }

        // 4. Lưu vào Database và lọc trùng lặp
        let savedCount = 0;
        const validItems: MinedKnowledgeItem[] = [];

        for (const item of allExtractedItems) {
            if (!item.question || !item.answer || !item.product) continue;
            if (item.question.length < 5 || item.answer.length < 5) continue;

            const cleanQ = item.question.trim();
            const cleanA = item.answer.trim();
            const cleanProd = item.product.trim();

            // Kiểm tra trùng lặp
            const existing = await prisma.knowledgeEntry.findFirst({
                where: {
                    workspaceId,
                    question: { contains: cleanQ.slice(0, 25) },
                },
            });

            if (!existing) {
                await prisma.knowledgeEntry.create({
                    data: {
                        workspaceId,
                        product: cleanProd,
                        question: cleanQ,
                        answer: cleanA,
                        keywords: Array.isArray(item.keywords) ? item.keywords : [],
                        source: 'chat_history_miner',
                    },
                });
                savedCount++;
            }
            validItems.push(item);
        }

        console.log(`[KnowledgeMiner] Workspace ${workspaceId}: Đã trích xuất ${validItems.length} mục, lưu mới ${savedCount} mục từ ${eligibleConvs.length} hội thoại.`);

        return {
            conversationsScanned: conversations.length,
            dialoguesAnalyzed: eligibleConvs.length,
            entriesExtracted: validItems.length,
            entriesSaved: savedCount,
            items: validItems,
        };
    },
};
