// Último passo do build na Vercel (ver vercel.json). Aplica as migrations pendentes só no deploy de
// produção: previews podem usar o mesmo DATABASE_URL e não devem alterar o banco real.
// Se a migration falhar, o build falha e a versão anterior continua no ar.
import { spawnSync } from "node:child_process";

const environment = process.env.VERCEL_ENV;

if (environment !== "production") {
  console.log(`Migrations ignoradas (VERCEL_ENV=${environment ?? "não definida"}).`);
  process.exit(0);
}

console.log("Aplicando migrations em produção...");
const result = spawnSync("npm run db:migrate", { stdio: "inherit", shell: true });

if (result.status !== 0) {
  console.error("Falha ao aplicar as migrations. Deploy interrompido.");
  process.exit(1);
}
