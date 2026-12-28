/* 盘析官网交互：首屏示意图表、定价渠道切换、复制校验值 */
(() => {
  'use strict';

  // ---------- 工具 ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const fmt = (n, d = 2) => Number(n).toFixed(d);
  const css = getComputedStyle(document.documentElement);
  const COL = {
    up: '#ef5350', down: '#26a69a', ema: '#e8b44a', grid: 'rgba(255,255,255,0.05)',
    text: '#7d8797', trigger: '#5aa9ff', volUp: 'rgba(239,83,80,0.35)', volDown: 'rgba(38,166,154,0.35)',
  };

  // ---------- 首屏：由固定种子生成的示意K线（非真实行情） ----------
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeSeries(n = 110) {
    const rnd = mulberry32(20261228);
    let price = 68200;
    const bars = [];
    let drift = 0;
    for (let i = 0; i < n; i++) {
      if (i % 22 === 0) drift = (rnd() - 0.44) * 0.0016;
      const shock = (rnd() - 0.5) * 0.0072 + drift + Math.sin(i / 9) * 0.0009;
      const open = price;
      const close = open * (1 + shock);
      const high = Math.max(open, close) * (1 + rnd() * 0.0034);
      const low = Math.min(open, close) * (1 - rnd() * 0.0034);
      bars.push({ open, high, low, close, vol: 0.4 + rnd() });
      price = close;
    }
    return bars;
  }

  function ema(values, period) {
    const k = 2 / (period + 1);
    const out = [];
    let prev = values[0];
    for (let i = 0; i < values.length; i++) {
      prev = i === 0 ? values[i] : values[i] * k + prev * (1 - k);
      out.push(prev);
    }
    return out;
  }

  function atr(bars, period = 14) {
    const tr = bars.map((b, i) => i === 0 ? b.high - b.low
      : Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)));
    const out = [];
    let acc = tr.slice(0, period).reduce((a, b) => a + b, 0) / period;
    for (let i = 0; i < bars.length; i++) {
      if (i < period) { out.push(acc); continue; }
      acc = (acc * (period - 1) + tr[i]) / period;
      out.push(acc);
    }
    return out;
  }

  // 在给定序列上标注若干波段反转点：摆动极值 + 后续回撤 ≥ 1.6×ATR 视为已确认
  function findPivots(bars, atrArr) {
    const pivots = [];
    const win = 4;
    for (let i = win; i < bars.length - win - 1; i++) {
      let isHigh = true, isLow = true;
      for (let j = i - win; j <= i + win && j < bars.length; j++) {
        if (j === i) continue;
        if (bars[j].high >= bars[i].high) isHigh = false;
        if (bars[j].low <= bars[i].low) isLow = false;
      }
      if (isHigh) {
        let pull = 0;
        for (let j = i + 1; j < Math.min(bars.length, i + 9); j++) pull = Math.max(pull, bars[i].high - bars[j].low);
        if (pull >= atrArr[i] * 1.6) pivots.push({ i, type: 'short', price: bars[i].high });
      } else if (isLow) {
        let pull = 0;
        for (let j = i + 1; j < Math.min(bars.length, i + 9); j++) pull = Math.max(pull, bars[j].high - bars[i].low);
        if (pull >= atrArr[i] * 1.6) pivots.push({ i, type: 'long', price: bars[i].low });
      }
    }
    return pivots.filter((p, idx, arr) => idx === 0 || p.i - arr[idx - 1].i >= 10);
  }

  const DATA = makeSeries();
  const EMA = ema(DATA.map((b) => b.close), 20);
  const ATR = atr(DATA, 14);
  const PIVOTS = findPivots(DATA, ATR);

  function drawChart() {
    const canvas = $('#heroChart');
    if (!canvas) return;
    const box = canvas.parentElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(280, box.clientWidth), H = Math.max(220, box.clientHeight);
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const padR = 80, padL = 12, padT = 16, padB = 10;
    const volH = Math.round((H - padT - padB) * 0.17);
    const chartB = H - padB - volH - 6;
    const plotW = W - padL - padR;
    const bars = DATA;
    const n = bars.length;
    const step = plotW / n;
    const bw = Math.max(2, step * 0.58);

    let hi = -Infinity, lo = Infinity;
    for (const b of bars) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); }
    for (const p of PIVOTS) { hi = Math.max(hi, p.price + (hi - lo) * 0.02); lo = Math.min(lo, p.price - (hi - lo) * 0.02); }
    const span = (hi - lo) * 1.08;
    const mid = (hi + lo) / 2;
    hi = mid + span / 2; lo = mid - span / 2;
    const y = (p) => padT + (hi - p) / (hi - lo) * (chartB - padT);
    const x = (i) => padL + (i + 0.5) * step;

    // 网格与价格轴
    ctx.font = '10px ui-monospace, Consolas, monospace';
    ctx.textBaseline = 'middle';
    for (let g = 0; g <= 4; g++) {
      const gy = padT + ((chartB - padT) * g) / 4;
      ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, gy + 0.5); ctx.lineTo(W - padR, gy + 0.5); ctx.stroke();
      const price = hi - (hi - lo) * (g / 4);
      ctx.fillStyle = COL.text; ctx.textAlign = 'left';
      ctx.fillText(price.toLocaleString('en-US', { maximumFractionDigits: 0 }), W - padR + 8, gy);
    }

    // 成交量
    const volMax = Math.max(...bars.map((b) => b.vol));
    const volTop = chartB + 8;
    for (let i = 0; i < n; i++) {
      const b = bars[i];
      const up = b.close >= b.open;
      const vh = Math.max(1, (b.vol / volMax) * (volH - 2));
      ctx.fillStyle = up ? COL.volUp : COL.volDown;
      ctx.fillRect(x(i) - bw / 2, volTop + (volH - vh), bw, vh);
    }

    // K 线
    for (let i = 0; i < n; i++) {
      const b = bars[i];
      const up = b.close >= b.open;
      const c = up ? COL.up : COL.down;
      ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x(i) + 0.5, y(b.high)); ctx.lineTo(x(i) + 0.5, y(b.low)); ctx.stroke();
      const yo = y(b.open), yc = y(b.close);
      const top = Math.min(yo, yc), h = Math.max(1.2, Math.abs(yc - yo));
      ctx.fillRect(x(i) - bw / 2, top, bw, h);
    }

    // EMA20
    ctx.strokeStyle = COL.ema; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.9;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const py = y(EMA[i]);
      i === 0 ? ctx.moveTo(x(i), py) : ctx.lineTo(x(i), py);
    }
    ctx.stroke(); ctx.globalAlpha = 1;

    // 波段极值反转标记
    for (const p of PIVOTS) {
      const px = x(p.i), py = y(p.price);
      const isLong = p.type === 'long';
      const col = isLong ? COL.up : COL.down;
      const dir = isLong ? 1 : -1;
      ctx.fillStyle = col;
      ctx.beginPath();
      const ty = py + dir * 12;
      ctx.moveTo(px, py + dir * 6);
      ctx.lineTo(px - 4.5, ty);
      ctx.lineTo(px + 4.5, ty);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isLong ? '#ffb3b1' : '#8fe3da';
      ctx.textAlign = 'center';
      ctx.font = '10px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(isLong ? '转多' : '转空', px, ty + dir * 10);
    }

    // 临界收盘价触发线：取最近一个空头极值向下 2×ATR（示意）
    const lastShort = [...PIVOTS].reverse().find((p) => p.type === 'short') || PIVOTS[PIVOTS.length - 1];
    if (lastShort) {
      const a = ATR[Math.min(ATR.length - 1, lastShort.i + 3)];
      const trig = lastShort.price - a * 2;
      const ty = y(trig);
      if (ty > padT && ty < chartB) {
        ctx.strokeStyle = COL.trigger; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(padL, ty + 0.5); ctx.lineTo(W - padR, ty + 0.5); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = COL.trigger;
        const label = '临界 ' + trig.toLocaleString('en-US', { maximumFractionDigits: 0 });
        ctx.font = '10px ui-monospace, Consolas, monospace';
        const tw = ctx.measureText(label).width + 12;
        ctx.fillRect(W - padR + 2, ty - 8, tw, 16);
        ctx.fillStyle = '#06101c'; ctx.textAlign = 'left';
        ctx.fillText(label, W - padR + 8, ty);
      }
    }

    // 最新价与角标
    const last = bars[n - 1];
    const ly = y(last.close);
    ctx.strokeStyle = 'rgba(232,180,74,0.4)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(padL, ly + 0.5); ctx.lineTo(W - padR, ly + 0.5); ctx.stroke();
    ctx.setLineDash([]);
    const lastTag = last.close.toLocaleString('en-US', { maximumFractionDigits: 0 });
    ctx.font = '10px ui-monospace, Consolas, monospace';
    const lw = ctx.measureText(lastTag).width + 12;
    ctx.fillStyle = COL.ema;
    ctx.fillRect(W - padR + 2, ly - 8, lw, 16);
    ctx.fillStyle = '#171208'; ctx.textAlign = 'left';
    ctx.fillText(lastTag, W - padR + 8, ly);

    // 左上角图例
    ctx.font = '11px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = COL.ema; ctx.fillRect(padL, 6, 14, 2);
    ctx.fillStyle = COL.text;
    ctx.fillText('EMA20', padL + 18, 7);
  }

  let raf = 0;
  function scheduleChart() {
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { raf = 0; drawChart(); });
  }

  // ---------- 定价：人民币（爱发电）/ USD（Creem）切换 ----------
  function initPricing() {
    const buttons = $$('[data-channel]');
    const cards = $$('.price[data-cny]');
    if (!buttons.length || !cards.length) return;
    const apply = (ch) => {
      buttons.forEach((b) => {
        const on = b.dataset.channel === ch;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      cards.forEach((c) => {
        const val = $('.amount-val', c);
        const btn = $('.btn', c);
        if (val) val.textContent = c.dataset[ch];
        if (btn) {
          btn.href = c.dataset[ch + 'Href'];
          btn.textContent = c.dataset[ch + 'Label'];
        }
      });
      const note = $('#priceNote');
      if (note) note.textContent = ch === 'usd'
        ? '以美元结算，由 Creem 作为记录商户（Merchant of Record）处理税费；授权码在付款后自动发送到你的邮箱。'
        : '人民币价格，付款后由爱发电自动发送 PXK1 离线授权码；一次性购买，不自动续费。';
    };
    buttons.forEach((b) => b.addEventListener('click', () => apply(b.dataset.channel)));
    apply('cny');
  }

  // ---------- 复制校验值/命令 ----------
  function initCopy() {
    $$('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const text = btn.dataset.copy;
        try {
          await navigator.clipboard.writeText(text);
        } catch (e) {
          const ta = document.createElement('textarea');
          ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); } catch (_) { /* 忽略 */ }
          ta.remove();
        }
        const old = btn.textContent;
        btn.textContent = btn.dataset.copied || '已复制';
        setTimeout(() => { btn.textContent = old; }, 1400);
      });
    });
  }

  function init() {
    if ($('#heroChart')) {
      scheduleChart();
      if ('ResizeObserver' in window) new ResizeObserver(scheduleChart).observe($('#heroChart').parentElement);
      else window.addEventListener('resize', scheduleChart);
    }
    initPricing();
    initCopy();
    $$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
