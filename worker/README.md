# Links de carta (Cloudflare)

O `worker.js` guarda as cartas cifradas que viram link (`givemedia.art/c#...`).
O navegador cifra a carta antes de enviar; o worker nunca vê a chave.

1. R2 → criar bucket `remedia-cartas` → Settings → Object lifecycle rules → apagar objetos depois de 30 dias.
2. Workers & Pages → Create → Worker `remedia-cartas` → Edit code → colar `worker.js` → Deploy.
3. No worker: Settings → Bindings → Add → R2 bucket → nome da variável `CARTAS`, bucket `remedia-cartas`.
4. Copiar o endereço do worker (`https://remedia-cartas.<conta>.workers.dev`) para `SHARE_API` em `index.html` e `c.html`.
