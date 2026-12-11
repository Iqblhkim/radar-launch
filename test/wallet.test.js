'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Wallet = require('../public/wallet.js');

const PK = 'FwVYoFhusw6aGqn1WWE53qyirPGikWRDWoYF6LcL1DqW';
const PK2 = 'So11111111111111111111111111111111111111112';

test('normalizePublicKey menerima semua bentuk umum wallet', () => {
  assert.equal(Wallet.normalizePublicKey(PK), PK);
  assert.equal(Wallet.normalizePublicKey({ publicKey: { toString: () => PK } }), PK);
  assert.equal(Wallet.normalizePublicKey({ accounts: [{ address: PK }] }), PK);
  assert.equal(Wallet.normalizePublicKey([{ publicKey: PK }]), PK);
  assert.equal(Wallet.normalizePublicKey(new Uint8Array(32)), '11111111111111111111111111111111');
  assert.equal(Wallet.normalizePublicKey(undefined), null);
  assert.equal(Wallet.normalizePublicKey({ publicKey: undefined }), null);
  assert.equal(Wallet.normalizePublicKey('[object Object]'), null);
});

test('discover menemukan Phantom Bitget Solflare Backpack OKX Trust dan umum tanpa duplikat', () => {
  const mk = (extra) => Object.assign({
    connect: async () => ({ publicKey: PK }),
    signTransaction: async (tx) => tx,
  }, extra);
  const phantom = mk({ isPhantom: true });
  const bitget = mk({});
  const solflare = mk({ isSolflare: true });
  const backpack = mk({});
  const okx = mk({});
  const trust = mk({});
  const win = {
    phantom: { solana: phantom },
    solana: phantom,
    bitkeep: { solana: bitget },
    solflare,
    backpack: { solana: backpack },
    okxwallet: { solana: okx },
    trustwallet: { solana: trust },
  };
  const found = Wallet.discover(win, []);
  assert.deepEqual(found.map((w) => w.name),
    ['Phantom', 'Bitget Wallet', 'Solflare', 'Backpack', 'OKX Wallet', 'Trust Wallet']);
});

test('connect Bitget yang mengembalikan array akun tidak crash toString', async () => {
  const provider = {
    connect: async () => [{ address: PK }],
    getAccount: async () => PK,
    signTransaction: async () => [{ signedTransaction: new Uint8Array([1, 2, 3]) }],
  };
  const [adapter] = Wallet.discover({ bitkeep: { solana: provider } }, []);
  await Wallet.connect(adapter);
  assert.equal(adapter.name, 'Bitget Wallet');
  assert.equal(adapter.publicKey, PK);
  const signed = await Wallet.signTransaction(adapter, { fake: true }, new Uint8Array([9]));
  assert.deepEqual(Array.from(signed), [1, 2, 3]);
});

test('connect provider umum dan publicKey sesudah connect', async () => {
  const provider = {
    publicKey: null,
    async connect() { this.publicKey = { toBase58: () => PK2 }; return {}; },
    signTransaction: async () => ({ serialize: () => new Uint8Array([7, 8]) }),
  };
  const [adapter] = Wallet.discover({ solana: provider }, []);
  await Wallet.connect(adapter);
  assert.equal(adapter.publicKey, PK2);
  assert.deepEqual(Array.from(await Wallet.signTransaction(adapter, {}, new Uint8Array())), [7, 8]);
});

test('Wallet Standard connect dan sign memakai akun + bytes + chain mainnet', async () => {
  const account = { address: PK, publicKey: new Uint8Array(32), chains: ['solana:mainnet'] };
  let signInput = null;
  const standard = {
    name: 'Contoh Wallet',
    icon: 'data:image/png;base64,x',
    chains: ['solana:mainnet'],
    accounts: [],
    features: {
      'standard:connect': { connect: async () => ({ accounts: [account] }) },
      'solana:signTransaction': {
        signTransaction: async (input) => {
          signInput = input;
          return [{ signedTransaction: new Uint8Array([4, 5, 6]) }];
        },
      },
    },
  };
  const [adapter] = Wallet.discover({}, [standard]);
  await Wallet.connect(adapter);
  assert.equal(adapter.publicKey, PK);
  const signed = await Wallet.signTransaction(adapter, null, new Uint8Array([1, 2]));
  assert.deepEqual(Array.from(signed), [4, 5, 6]);
  assert.equal(signInput.account, account);
  assert.deepEqual(Array.from(signInput.transaction), [1, 2]);
  assert.equal(signInput.chain, 'solana:mainnet');
});

test('registry Wallet Standard menerima register-wallet dan app-ready', () => {
  const listeners = {};
  const win = {
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
    addEventListener(type, fn) { listeners[type] = fn; },
    dispatchEvent(event) {
      if (event.type === 'wallet-standard:app-ready') {
        event.detail.register({ name: 'Dari App Ready' });
      }
    },
  };
  const registry = Wallet.createStandardRegistry(win);
  listeners['wallet-standard:register-wallet']({ detail: ({ register }) => register({ name: 'Dari Event' }) });
  assert.deepEqual(registry.get().map((w) => w.name), ['Dari App Ready', 'Dari Event']);
});

test('tanpa wallet discover kosong dan connect gagal dengan pesan jelas', async () => {
  assert.deepEqual(Wallet.discover({}, []), []);
  const provider = { connect: async () => ({}), signTransaction: async () => null };
  const [adapter] = Wallet.discover({ solana: provider }, []);
  await assert.rejects(() => Wallet.connect(adapter), /tidak memberikan alamat Solana/);
});
