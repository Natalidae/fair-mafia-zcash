import { createWalletClient, formatZec } from '@zcashlabs/zcash.js';
const wallet = await createWalletClient('https://testnet.zec.rocks:443',{network:'testnet',storage:{kind:'node-filesystem',path:'./data/host-wallet'}});
try {
  const s = await wallet.sync(); console.log('sync', s.targetReached, JSON.stringify(s,(k,v)=>typeof v==='bigint'?v.toString():v).slice(0,300));
  for (const a of await wallet.accounts.list()) {
    const b = await wallet.getBalance({accountId:a.id});
    console.log(a.name, a.id, b.amounts && JSON.stringify(b.amounts,(k,v)=>typeof v==='bigint'?formatZec(v):v).slice(0,500));
  }
} finally { await wallet.close(); }
process.exit(0);
