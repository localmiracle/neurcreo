import { processOne, expireLeases } from "./jobs";
import { db } from "./db";
let stop = false;
process.on("SIGINT", () => {
  stop = true;
});
process.on("SIGTERM", () => {
  stop = true;
});
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function loop() {
  while (!stop) {
    try {
      if (!(await processOne())) await wait(1000);
    } catch {
      console.error("Worker: database temporarily unavailable");
      await wait(3000);
    }
  }
}
await expireLeases();
const timer = setInterval(() => void expireLeases().catch(() => {}), 60000);
console.log("NeurCreo App Studio worker ready");
await Promise.all(
  Array.from(
    {
      length: Math.max(
        1,
        Math.min(4, Number(process.env.WORKER_CONCURRENCY) || 2),
      ),
    },
    loop,
  ),
);
clearInterval(timer);
await db.end();
