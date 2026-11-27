// A shared FIFO limit keeps concurrency bounded even when several documents run together.
export function createQueue(limit) {
  let active = 0;
  const waiting = [];
  const drain = () => {
    while (active < limit && waiting.length) {
      const { work, resolve, reject } = waiting.shift();
      active++;
      Promise.resolve().then(work).then(resolve, reject).finally(() => { active--; drain(); });
    }
  };
  return (work) => new Promise((resolve, reject) => { waiting.push({ work, resolve, reject }); drain(); });
}
