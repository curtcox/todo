// Runs jobs in a module worker with an AbortSignal and a deadline. Cancelling or
// running late terminates the worker, except that a worker still starting is kept
// when its job is cancelled. Results carry job ids, so a stale one is never applied.
// Jobs run one at a time per client.
export function createTodoWorker({ deadline = 5000 } = {}) {
  let worker = null, started = false, nextId = 0;
  const reset = () => { worker?.terminate(); worker = null; started = false; };
  function run(kind, payload, signal) {
    if (signal?.aborted) return Promise.reject(new DOMException('Cancelled', 'AbortError'));
    if (!worker) {
      const fresh = worker = new Worker(new URL('./workers/todo.worker.js', import.meta.url), { type: 'module', name: 'todo' });
      fresh.addEventListener('message', () => { if (worker === fresh) started = true; }, { once: true });
    }
    const id = ++nextId, current = worker;
    return new Promise((resolve, reject) => {
      const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); current.removeEventListener('message', message); current.removeEventListener('error', failure); };
      const fail = error => { done(); if (worker === current) reset(); reject(error); };
      const abort = () => { if (started) fail(new DOMException('Cancelled', 'AbortError')); else { done(); reject(new DOMException('Cancelled', 'AbortError')); } };
      const timer = setTimeout(() => fail(new Error(`Reading the list took longer than ${deadline / 1000} seconds and was stopped.`)), deadline);
      const message = ({ data }) => { if (data?.id !== id) return; done(); data.error ? reject(new Error(data.error)) : resolve(data.result); };
      const failure = event => { event.preventDefault?.(); fail(new Error(event.message || 'The worker failed to start.')); };
      signal?.addEventListener('abort', abort, { once: true });
      current.addEventListener('message', message); current.addEventListener('error', failure);
      current.postMessage({ id, kind, ...payload });
    });
  }
  return { run };
}
