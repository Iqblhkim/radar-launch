/* Radar Launch wallet adapter.
   Mendukung wallet Solana injected lama (Phantom, Bitget/BitKeep, Solflare,
   Backpack, OKX, Trust, dan provider umum window.solana) serta wallet yang
   mendaftarkan diri lewat Wallet Standard. Tidak ada seed/private key yang
   pernah dibaca atau dikirim: connect/sign selalu dilakukan wallet user. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RadarWallet = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

  function bytesToBase58(bytes) {
    const input = Array.from(bytes || []);
    if (!input.length || input.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return null;
    let zeros = 0;
    while (zeros < input.length && input[zeros] === 0) zeros++;
    if (zeros === input.length) return '1'.repeat(zeros);
    const digits = [0];
    for (let i = zeros; i < input.length; i++) {
      let carry = input[i];
      for (let j = 0; j < digits.length; j++) {
        carry += digits[j] << 8;
        digits[j] = carry % 58;
        carry = (carry / 58) | 0;
      }
      while (carry) {
        digits.push(carry % 58);
        carry = (carry / 58) | 0;
      }
    }
    return '1'.repeat(zeros) + digits.reverse().map((d) => BASE58[d]).join('');
  }

  function isBytes(value) {
    return value instanceof Uint8Array ||
      (Array.isArray(value) && value.length > 0 && value.every((b) => Number.isInteger(b) && b >= 0 && b <= 255));
  }

  function validAddress(value) {
    return typeof value === 'string' &&
      value.length >= 32 && value.length <= 44 &&
      /^[1-9A-HJ-NP-Za-km-z]+$/.test(value);
  }

  /* Public key wallet bentuknya beda-beda: string, PublicKey web3.js,
     {address}, {publicKey}, akun Wallet Standard, array akun, atau bytes. */
  function normalizePublicKey(value, depth) {
    depth = depth || 0;
    if (value == null || depth > 5) return null;
    if (typeof value === 'string') return validAddress(value.trim()) ? value.trim() : null;
    if (isBytes(value)) {
      if (value.length !== 32) return null;
      const encoded = bytesToBase58(value);
      return validAddress(encoded) ? encoded : null;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = normalizePublicKey(item, depth + 1);
        if (found) return found;
      }
      return null;
    }
    if (typeof value === 'object') {
      for (const key of ['address', 'publicKey', 'account', 'accounts', 'result', 'data']) {
        if (value[key] != null) {
          const found = normalizePublicKey(value[key], depth + 1);
          if (found) return found;
        }
      }
      if (typeof value.toBase58 === 'function') {
        try {
          const encoded = value.toBase58();
          if (validAddress(encoded)) return encoded;
        } catch (_) { /* lanjut ke toString */ }
      }
      if (typeof value.toString === 'function') {
        try {
          const encoded = value.toString();
          if (validAddress(encoded)) return encoded;
        } catch (_) { /* bukan public key */ }
      }
      if (isBytes(value._bn) || isBytes(value.bytes)) {
        return normalizePublicKey(value._bn || value.bytes, depth + 1);
      }
    }
    return null;
  }

  function providerName(provider, fallback) {
    if (!provider || typeof provider !== 'object') return fallback;
    if (provider.isPhantom) return 'Phantom';
    if (provider.isBitKeep || provider.isBitget || provider.isBitgetWallet) return 'Bitget Wallet';
    if (provider.isSolflare) return 'Solflare';
    if (provider.isBackpack) return 'Backpack';
    if (provider.isOkxWallet || provider.isOKExWallet || provider.isOkexWallet) return 'OKX Wallet';
    if (provider.isTrust || provider.isTrustWallet) return 'Trust Wallet';
    if (provider.isCoinbaseWallet) return 'Coinbase Wallet';
    return fallback;
  }

  function usableLegacy(provider) {
    return !!provider && typeof provider === 'object' &&
      typeof provider.connect === 'function' &&
      typeof provider.signTransaction === 'function';
  }

  function legacyCandidates(win) {
    if (!win) return [];
    const solana = win.solana;
    const candidates = [
      ['Phantom', win.phantom && win.phantom.solana],
      ['Phantom', solana && solana.isPhantom ? solana : null],
      ['Bitget Wallet', win.bitkeep && win.bitkeep.solana],
      ['Bitget Wallet', win.bitgetWallet && win.bitgetWallet.solana],
      ['Bitget Wallet', solana && (solana.isBitKeep || solana.isBitget || solana.isBitgetWallet) ? solana : null],
      ['Solflare', win.solflare && win.solflare.solana ? win.solflare.solana : win.solflare],
      ['Solflare', solana && solana.isSolflare ? solana : null],
      ['Backpack', win.backpack && win.backpack.solana ? win.backpack.solana : win.backpack],
      ['Backpack', win.xnft && win.xnft.solana],
      ['Backpack', solana && solana.isBackpack ? solana : null],
      ['OKX Wallet', win.okxwallet && win.okxwallet.solana],
      ['OKX Wallet', solana && (solana.isOkxWallet || solana.isOKExWallet || solana.isOkexWallet) ? solana : null],
      ['Trust Wallet', win.trustwallet && win.trustwallet.solana],
      ['Trust Wallet', win.trustWallet && win.trustWallet.solana],
      ['Coinbase Wallet', win.coinbaseSolana],
      ['Wallet Solana', solana],
    ];
    const seen = new Set();
    const wallets = [];
    for (const [fallback, provider] of candidates) {
      if (!usableLegacy(provider) || seen.has(provider)) continue;
      seen.add(provider);
      const name = providerName(provider, fallback);
      wallets.push({
        id: 'legacy:' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name,
        kind: 'legacy',
        provider,
        account: null,
        publicKey: normalizePublicKey(provider.publicKey),
      });
    }
    return wallets;
  }

  function standardCandidates(wallets) {
    const seen = new Set();
    const out = [];
    for (const wallet of wallets || []) {
      if (!wallet || seen.has(wallet)) continue;
      const features = wallet.features || {};
      const chains = Array.isArray(wallet.chains) ? wallet.chains : [];
      const solanaChain = chains.some((chain) => String(chain).startsWith('solana:'));
      const canConnect = features['standard:connect'] && typeof features['standard:connect'].connect === 'function';
      const canSign = features['solana:signTransaction'] &&
        typeof features['solana:signTransaction'].signTransaction === 'function';
      if (!canConnect || !canSign || (chains.length && !solanaChain)) continue;
      seen.add(wallet);
      out.push({
        id: 'standard:' + String(wallet.name || 'wallet').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name: String(wallet.name || 'Wallet Solana'),
        kind: 'standard',
        wallet,
        icon: typeof wallet.icon === 'string' ? wallet.icon : null,
        account: Array.isArray(wallet.accounts) ? wallet.accounts[0] || null : null,
        publicKey: normalizePublicKey(wallet.accounts),
      });
    }
    return out;
  }

  function discover(win, standardWallets) {
    const legacy = legacyCandidates(win);
    const standard = standardCandidates(standardWallets);
    /* Wallet yang sama sering muncul dua jalur (mis. Phantom legacy +
       Wallet Standard). Utamakan nama yang sama satu saja, legacy dulu
       karena signTransaction-nya paling kompatibel dengan web3.js. */
    const names = new Set(legacy.map((wallet) => wallet.name.toLowerCase()));
    return legacy.concat(standard.filter((wallet) => !names.has(wallet.name.toLowerCase())));
  }

  /* Registry Wallet Standard tanpa dependency. Wallet mendaftar lewat
     event register-wallet, atau menjawab app-ready saat app siap. */
  function createStandardRegistry(win) {
    const wallets = new Set();
    const register = (...items) => {
      for (const wallet of items) if (wallet) wallets.add(wallet);
      return () => { for (const wallet of items) wallets.delete(wallet); };
    };
    if (win && typeof win.addEventListener === 'function') {
      try {
        win.addEventListener('wallet-standard:register-wallet', (event) => {
          try {
            if (event && typeof event.detail === 'function') event.detail({ register });
          } catch (_) { /* wallet lain tetap bisa daftar */ }
        });
      } catch (_) { /* legacy tetap jalan */ }
      try {
        const detail = Object.freeze({ register });
        const event = typeof win.CustomEvent === 'function'
          ? new win.CustomEvent('wallet-standard:app-ready', { detail })
          : { type: 'wallet-standard:app-ready', detail };
        win.dispatchEvent(event);
      } catch (_) { /* legacy tetap jalan */ }
    }
    return { register, get: () => Array.from(wallets) };
  }

  async function connect(adapter) {
    if (!adapter) throw new Error('Wallet belum dipilih');
    let result;
    if (adapter.kind === 'standard') {
      result = await adapter.wallet.features['standard:connect'].connect();
      const accounts = (result && result.accounts) || adapter.wallet.accounts || [];
      adapter.account = accounts[0] || adapter.account || null;
      adapter.publicKey = normalizePublicKey(accounts) || normalizePublicKey(result) || adapter.publicKey;
    } else {
      result = await adapter.provider.connect();
      adapter.publicKey = normalizePublicKey(result) ||
        normalizePublicKey(adapter.provider.publicKey) || adapter.publicKey;
      if (!adapter.publicKey && typeof adapter.provider.getAccount === 'function') {
        try { adapter.publicKey = normalizePublicKey(await adapter.provider.getAccount()); } catch (_) { /* pesan di bawah */ }
      }
      if (!adapter.publicKey && typeof adapter.provider.getAccounts === 'function') {
        try { adapter.publicKey = normalizePublicKey(await adapter.provider.getAccounts()); } catch (_) { /* pesan di bawah */ }
      }
    }
    if (!adapter.publicKey) {
      throw new Error(adapter.name + ' terhubung tetapi tidak memberikan alamat Solana. ' +
        'Pastikan akun Solana aktif di wallet, lalu coba lagi.');
    }
    return adapter;
  }

  function signedBytes(result, depth) {
    depth = depth || 0;
    if (result == null || depth > 5) return null;
    if (isBytes(result)) return Uint8Array.from(result);
    if (Array.isArray(result)) {
      for (const item of result) {
        const found = signedBytes(item, depth + 1);
        if (found) return found;
      }
      return null;
    }
    if (typeof result === 'object') {
      if (typeof result.serialize === 'function') {
        try {
          const bytes = result.serialize();
          if (isBytes(bytes)) return Uint8Array.from(bytes);
        } catch (_) { /* coba bentuk lain */ }
      }
      for (const key of ['signedTransaction', 'transaction', 'signedTx', 'data', 'result']) {
        if (result[key] != null) {
          const found = signedBytes(result[key], depth + 1);
          if (found) return found;
        }
      }
    }
    return null;
  }

  /* txObject untuk provider legacy; unsignedBytes untuk Wallet Standard. */
  async function signTransaction(adapter, txObject, unsignedBytes) {
    if (!adapter) throw new Error('Connect wallet dulu untuk swap');
    let result;
    if (adapter.kind === 'standard') {
      const account = adapter.account ||
        (Array.isArray(adapter.wallet.accounts) ? adapter.wallet.accounts[0] : null);
      if (!account) throw new Error('Akun ' + adapter.name + ' belum terhubung. Connect ulang wallet-nya.');
      result = await adapter.wallet.features['solana:signTransaction'].signTransaction({
        account,
        transaction: Uint8Array.from(unsignedBytes),
        chain: 'solana:mainnet',
      });
    } else {
      result = await adapter.provider.signTransaction(txObject);
    }
    const bytes = signedBytes(result);
    if (!bytes || !bytes.length) {
      throw new Error(adapter.name + ' tidak mengembalikan transaksi bertanda tangan.');
    }
    return bytes;
  }

  return {
    bytesToBase58,
    normalizePublicKey,
    legacyCandidates,
    standardCandidates,
    discover,
    createStandardRegistry,
    connect,
    signedBytes,
    signTransaction,
  };
});
