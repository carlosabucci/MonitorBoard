#!/usr/bin/env node
/**
 * A vitrine em cluster local (#843): kind em cima do Docker que o projeto já
 * usa, sem cluster na nuvem e sem conta em lugar nenhum.
 *
 * O que ele faz, na ordem: confere as ferramentas, cria o cluster se não
 * existir, constrói a imagem da API, carrega a imagem no cluster (o kind não
 * puxa do Docker da máquina sozinho) e aplica a sobreposição `local`.
 *
 * Uso:
 *   node scripts/k8s-local.mjs            # sobe tudo e espera o rollout
 *   node scripts/k8s-local.mjs --sem-build # reaproveita a imagem já construída
 *   node scripts/k8s-local.mjs --limpar    # derruba o cluster
 *
 * Precisa de `docker`, `kind` e `kubectl` no PATH. Nada disso é dependência do
 * projeto: o manifesto é vitrine, e quem quiser ver precisa instalar três
 * binários (o runbook diz como).
 */
import { execFileSync } from "node:child_process";

export const CLUSTER = process.env.KIND_CLUSTER ?? "monitorboard";
export const IMAGEM = "monitorboard-api:local";
export const OVERLAY = "server/k8s/overlays/local";
export const NAMESPACE = "monitorboard";
export const DEPLOY = "monitorboard-api";

/** A ferramenta existe e responde? */
export function tem(comando) {
  try {
    execFileSync(comando, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** O que falta para o script poder rodar, em ordem de instalação. */
export function faltando(checar = tem) {
  return [
    { comando: "docker", dica: "https://docs.docker.com/engine/install/" },
    { comando: "kind", dica: "https://kind.sigs.k8s.io/docs/user/quick-start/#installation" },
    { comando: "kubectl", dica: "https://kubernetes.io/docs/tasks/tools/" },
  ].filter(({ comando }) => !checar(comando));
}

function rodar(comando, args, opcoes = {}) {
  return execFileSync(comando, args, { stdio: "inherit", ...opcoes });
}

/** O cluster do kind já existe? */
export function clusterExiste(saida) {
  return saida
    .split("\n")
    .map((linha) => linha.trim())
    .includes(CLUSTER);
}

function criarCluster() {
  console.log(`criando o cluster ${CLUSTER}...`);
  rodar("kind", ["create", "cluster", "--name", CLUSTER, "--wait", "120s"]);
}

function carregarImagem() {
  console.log(`carregando ${IMAGEM} no cluster...`);
  rodar("kind", ["load", "docker-image", IMAGEM, "--name", CLUSTER]);
}

function aplicar() {
  console.log(`aplicando ${OVERLAY}...`);
  rodar("kubectl", ["apply", "-k", OVERLAY]);
  rodar("kubectl", [
    "rollout",
    "status",
    `deployment/${DEPLOY}`,
    "-n",
    NAMESPACE,
    "--timeout=180s",
  ]);
}

function principal() {
  const argv = process.argv.slice(2);

  if (argv.includes("--limpar")) {
    console.log(`derrubando o cluster ${CLUSTER}...`);
    rodar("kind", ["delete", "cluster", "--name", CLUSTER]);
    console.log("cluster removido.");
    return;
  }

  const ausentes = faltando();
  if (ausentes.length > 0) {
    console.error("faltam ferramentas para a vitrine:");
    for (const { comando, dica } of ausentes) console.error(`  ${comando}: ${dica}`);
    process.exit(1);
  }

  const clusters = execFileSync("kind", ["get", "clusters"], { encoding: "utf8" });
  if (!clusterExiste(clusters)) criarCluster();

  if (!argv.includes("--sem-build")) {
    console.log("construindo a imagem da API...");
    rodar("docker", ["build", "--tag", IMAGEM, "server/nest-api"]);
  }
  carregarImagem();
  aplicar();

  console.log(`\npronto. Para ver: kubectl get pods -n ${NAMESPACE}`);
  console.log(
    `Para abrir a API no navegador: kubectl port-forward -n ${NAMESPACE} svc/${DEPLOY} 8080:80`,
  );
  console.log("HPA só mostra métrica com metrics-server no cluster (veja o runbook).");
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) principal();
