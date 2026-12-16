(function () {
  'use strict';
  var P = (1n << 255n) - 19n;

  function b2n(b) {
    var r = 0n;
    for (var i = 31; i >= 0; i--) r = (r << 8n) | BigInt(b[i]);
    return r;
  }
  function n2b(n) {
    var o = new Uint8Array(32);
    for (var i = 0; i < 32; i++) { o[i] = Number(n & 255n); n >>= 8n; }
    return o;
  }
  function modpow(b, e, m) {
    var r = 1n, x = b % m;
    while (e > 0n) {
      if (e & 1n) r = r * x % m;
      x = x * x % m;
      e >>= 1n;
    }
    return r;
  }
  function x25519(kBytes, uBytes) {
    var k = new Uint8Array(kBytes);
    k[0] &= 248; k[31] &= 127; k[31] |= 64;
    var kk = b2n(k), x1 = b2n(uBytes) % P;
    var x2 = 1n, z2 = 0n, x3 = x1, z3 = 1n, sw = 0n, t, tmp;
    for (t = 254; t >= 0; t--) {
      var bit = (kk >> BigInt(t)) & 1n;
      sw ^= bit;
      if (sw) {
        tmp = x2; x2 = x3; x3 = tmp;
        tmp = z2; z2 = z3; z3 = tmp;
      }
      sw = bit;
      var A = (x2 + z2) % P, AA = A * A % P;
      var B = (x2 - z2 + P) % P, BB = B * B % P;
      var E = (AA - BB + P) % P;
      var C = (x3 + z3) % P, D = (x3 - z3 + P) % P;
      var DA = D * A % P, CB = C * B % P;
      var s = (DA + CB) % P, d = (DA - CB + P) % P;
      x3 = s * s % P;
      z3 = x1 * (d * d % P) % P;
      x2 = AA * BB % P;
      z2 = E * ((AA + 121665n * E) % P) % P;
    }
    if (sw) {
      tmp = x2; x2 = x3; x3 = tmp;
      tmp = z2; z2 = z3; z3 = tmp;
    }
    return n2b(x2 * modpow(z2, P - 2n, P) % P);
  }

  function b64(bytes) { return btoa(String.fromCharCode.apply(null, Array.from(bytes))); }
  function ub64(s) {
    try {
      var raw = atob(String(s || '').trim());
      if (raw.length !== 32) return null;
      return Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
    } catch (e) { return null; }
  }

  var BASE9 = (function () { var a = new Uint8Array(32); a[0] = 9; return a; })();

  function wgKeys() {
    var priv = crypto.getRandomValues(new Uint8Array(32));
    priv[0] &= 248; priv[31] &= 127; priv[31] |= 64;
    return { privateKey: b64(priv), publicKey: b64(x25519(priv, BASE9)) };
  }
  function wgPub(priv) {
    var bytes = ub64(priv);
    return bytes ? b64(x25519(bytes, BASE9)) : null;
  }
  function pskGen() { return b64(crypto.getRandomValues(new Uint8Array(32))); }
  function passGen(len) {
    len = len || 20;
    var cs = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#%*-_';
    var a = crypto.getRandomValues(new Uint32Array(len));
    return Array.from(a).map(function (v) { return cs[v % cs.length]; }).join('');
  }

  var OK = (function () {
    function hex(s) {
      return Uint8Array.from(s.match(/../g).map(function (x) { return parseInt(x, 16); }));
    }
    try {
      var priv = hex('77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a');
      var pub = x25519(priv, BASE9);
      var got = Array.from(pub).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      return got === '8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a';
    } catch (e) { return false; }
  })();

  GC.crypto = { wgKeys: wgKeys, wgPub: wgPub, pskGen: pskGen, passGen: passGen, OK: OK };
})();