import { deltaE2000, aLab } from "@/lib/hilos-mapa";
const a = { r: 200, g: 30, b: 30 };
for (const b of [{ r: 230, g: 30, b: 60 }, { r: 240, g: 10, b: 40 }, { r: 170, g: 10, b: 30 }, { r: 225, g: 20, b: 20 }, { r: 235, g: 35, b: 50 }, { r: 175, g: 20, b: 20 }, { r: 240, g: 30, b: 30 }]) {
  const A = aLab(a), B = aLab(b);
  console.log(JSON.stringify(b), "de00", deltaE2000(a, b).toFixed(1), "de76", Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]).toFixed(1), "rgb", Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b).toFixed(1));
}
