import base from "./playwright.config";
export default { ...base, webServer: undefined, use: { ...(base as any).use, baseURL: "https://unitam-pv-nt.vercel.app" } };
