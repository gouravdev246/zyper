import { loadBackendEnv } from "./src/config/dataPaths.ts";

loadBackendEnv();

async function startServer() {
  const { default: app } = await import("./src/app.ts");
  const PORT = Number(process.env.PORT) || 5001;

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Server is Runn on http://127.0.0.1:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("[Backend] Failed to start server:", err);
  process.exit(1);
});
