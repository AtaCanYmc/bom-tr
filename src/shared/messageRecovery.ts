import type { BackgroundRequest, BackgroundResponse } from './messages.ts';

export async function sendWithWorkerRecovery(
  request: BackgroundRequest,
  send: (message: BackgroundRequest) => Promise<BackgroundResponse | undefined>,
): Promise<BackgroundResponse> {
  const replayable = request.type === 'CHECK_API_HEALTH' || request.type === 'SEARCH_COMPONENT' ||
    request.type === 'OPTIMIZE_CART' || request.type === 'GET_PRICE_HISTORY';
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await send(request);
      if (response && typeof response.ok === 'boolean') return response;
      throw new Error('Arka plan servisi yanıt vermedi.');
    } catch (err) {
      if (replayable && attempt === 0) continue;
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Arka plan servisi yanıt vermedi.',
        offline: true,
      };
    }
  }
}
