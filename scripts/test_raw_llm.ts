import { getWorkspaceAIRuntime } from '../src/modules/workspace/workspace.service';
import { aiService } from '../src/modules/ai/ai.service';

async function checkRawLLM() {
  const workspaceId = '69bfd57cfd909f6469310a48';
  const runtime = await getWorkspaceAIRuntime(workspaceId);
  const res = await aiService.completeRuntime(
    { baseUrl: runtime.baseUrl, apiKey: runtime.apiKey, timeoutMs: runtime.timeoutMs },
    {
      model: 'deepseek-v4-flash',
      messages: [
        { role: 'system', content: 'Bạn là tư vấn viên bán hàng Shop Phạm Trọng Dương (thientongtai.com). Xưng em gọi anh/chị. Dữ liệu: Gói Antigravity 1 tháng giá 100k, gói chủ fam 6-18 tháng. Trả lời ngắn 1-2 câu.' },
        { role: 'user', content: '1 thang gravity la nhieu anh' }
      ],
      max_tokens: 150,
      temperature: 0.6
    }
  );
  console.log('RAW LLM CHOICE:', res.choices[0]?.message?.content);
}
checkRawLLM();
