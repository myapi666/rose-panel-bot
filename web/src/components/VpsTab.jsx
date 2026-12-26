import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Cat, ChevronRight, ExternalLink, RefreshCw, Send } from 'lucide-react';
import { apiRequest, formatTimeAgo } from '../lib/api.js';
import { useI18n } from '../lib/i18n.jsx';
import { getTelegramWebApp, openExternalUrl } from '../lib/telegram.js';
import '../styles/vps.css';

const SITE = 'https://vps.meuxi.com';

function StockSummary({ summary }) {
  const { L } = useI18n();
  const segments = [
    { label: L('有货', 'In stock'), value: summary.available, color: 'var(--green)' },
    { label: L('售罄', 'Sold out'), value: summary.soldout, color: 'var(--text-muted)' },
    { label: L('预售', 'Preorder'), value: summary.preorder, color: 'var(--accent)' },
    { label: L('待确认', 'Unknown'), value: summary.unknown, color: 'var(--amber)' },
  ];

  return (
    <div className="vps-stock">
      {L(`${summary.merchants} 家商户，${summary.total} 个套餐`, `${summary.total} plans from ${summary.merchants} providers`)}
      {summary.total > 0 && (
        <div className="vps-bar" aria-hidden="true">
          {segments.filter(({ value }) => value > 0).map(({ label, value, color }) => (
            <span key={label} style={{ flex: value, background: color }} />
          ))}
        </div>
      )}
      <div className="vps-legend">
        {segments.filter(({ value }, index) => index === 0 || value > 0).map(({ label, value, color }) => (
          <span key={label}><i style={{ background: color }} aria-hidden="true" />{label} <b>{value}</b></span>
        ))}
      </div>
    </div>
  );
}

export default function VpsTab() {
  const { lang, L } = useI18n();
  const [stock, setStock] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);

  const refresh = useCallback(async (force = false) => {
    if (pending.current || document.hidden) return;
    pending.current = true;
    setLoading(true);
    try {
      const result = await apiRequest('/api/vps/stock', { timeoutMs: 9000, cache: force ? 'no-cache' : 'default' });
      if (result.ok !== true) throw new Error('Invalid stock response');
      setStock(result);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const refreshOnResume = () => refresh();
    const telegram = getTelegramWebApp();
    refreshOnResume();
    const timer = setInterval(refreshOnResume, 60000);
    document.addEventListener('visibilitychange', refreshOnResume);
    window.addEventListener('online', refreshOnResume);
    telegram?.onEvent?.('activated', refreshOnResume);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshOnResume);
      window.removeEventListener('online', refreshOnResume);
      telegram?.offEvent?.('activated', refreshOnResume);
    };
  }, [refresh]);

  const delayed = stock && (stock.delayed || Date.now() - stock.catalogAt > 15 * 60000);

  return (
    <div className="vps-tab">
      <section className="card" aria-labelledby="vps-stock-title">
        <div className="card-header">
          <h2 id="vps-stock-title"><Cat size={21} aria-hidden="true" />{L('蹲货喵', 'VPS stock')}</h2>
          <button type="button" className="btn btn-subtle" aria-disabled={loading} onClick={() => refresh(true)}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} aria-hidden="true" />
            {loading ? L('刷新中', 'Refreshing') : failed ? L('重试', 'Retry') : L('刷新', 'Refresh')}
          </button>
        </div>
        <div role="status">
          {loading && !stock && <p>{L('正在获取库存…', 'Loading stock…')}</p>}
          {failed && (!loading || stock) && (
            <p>{stock
              ? L('刷新失败，显示上次库存。', 'Refresh failed. Showing the last snapshot.')
              : L('暂时无法获取库存，可直接浏览套餐。', 'Stock unavailable. You can still browse plans.')}</p>
          )}
          {!failed && delayed && (
            <p>{L('库存数据可能有延迟，请以蹲货喵网站为准。', 'Stock data may be delayed. Check the site for current availability.')}</p>
          )}
        </div>
        {stock && (
          <>
            <StockSummary summary={stock.summary} />
            <p>
              {L('库存更新于 ', 'Stock updated ')}
              <time dateTime={new Date(stock.catalogAt).toISOString()}>{formatTimeAgo(stock.catalogAt, lang)}</time>
            </p>
          </>
        )}
        <div className="vps-actions">
          <button type="button" className="btn btn-primary" onClick={() => openExternalUrl(`${SITE}/?tab=all`)}>
            <ExternalLink size={16} aria-hidden="true" />{L('浏览套餐', 'All plans')}
          </button>
          <button type="button" className="btn btn-soft" onClick={() => openExternalUrl(`${SITE}/account/`)}>
            <Bell size={16} aria-hidden="true" />{L('管理订阅', 'Subscriptions')}
          </button>
        </div>
        <button type="button" className="btn btn-block btn-subtle" onClick={() => openExternalUrl('https://t.me/DunHuoMiaoBot')}>
          <Send size={16} aria-hidden="true" />{L('打开补货机器人', 'Open restock bot')}
        </button>
        <p>{L('登录蹲货喵网站管理订阅，补货通知由原机器人发送。', 'Sign in on the site to manage alerts from @DunHuoMiaoBot.')}</p>
      </section>
      <section className="card" aria-labelledby="vps-restocks-title">
        <div className="card-header">
          <h2 className="card-title" id="vps-restocks-title">{L('最近补货', 'Recent restocks')}</h2>
          <button type="button" className="btn btn-soft" onClick={() => openExternalUrl(`${SITE}/events/?type=restock`)}>
            {L('全部记录', 'All events')}<ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
        {stock?.restocks.length === 0 && (
          <p>{delayed
            ? L('库存更新延迟，暂时无法确认补货。', 'Stock updates are delayed, so recent restocks are unconfirmed.')
            : L('近 24 小时暂无仍有货的补货套餐。', 'No plans restocked in the past 24 hours are still available.')}</p>
        )}
        {stock?.restocks.map((offer) => (
          <button key={offer.id} type="button" className="vps-offer"
            onClick={() => openExternalUrl(`${SITE}/offers/${offer.id}/`)}>
            <span className="vps-offer-details">
              <span>{offer.vendor}</span>
              <strong>{offer.name}</strong>
              {offer.price && <b>{offer.price}</b>}
            </span>
            <time dateTime={new Date(offer.at).toISOString()}>{formatTimeAgo(offer.at, lang)}</time>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        ))}
      </section>
    </div>
  );
}
