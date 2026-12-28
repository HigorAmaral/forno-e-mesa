import { runSeed } from "./seed.ts";
import { prisma } from "./prisma.ts";

runSeed()
  .then(() => {
    console.log("Seed Forno & Mesa v2 concluído com sucesso!");
  })
  .catch((err) => {
    console.error("Erro ao executar seed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
