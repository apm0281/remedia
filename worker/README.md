# Links de carta (Cloudflare)

O `worker.js` guarda as cartas cifradas que viram link (`givemedia.art/c#...`).
O navegador cifra a carta antes de enviar; o worker nunca vê a chave.
Para ligar: colar o endereço do worker em `config.js`, na raiz do repositório.
O passo a passo completo está no doc "Re-media: ativar links de carta".
