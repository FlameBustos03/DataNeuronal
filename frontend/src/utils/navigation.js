export const NAVIGATION_ROUTES = {
  main: 'main',
  markets: 'markets',
  indicators: 'indicators',
  predictions: 'predictions',
  explore: 'explore',
  news: 'news',
  bubbles: 'bubbles',
  quant: 'quant',
  heatmaps: 'heatmaps',
  analysis: 'analysis',
  intel: 'intel',
  chats: 'chats',
  notebook: 'notebook',
  stream: 'stream',
  notifications: 'notifications',
};

/**
 * Search always lands on the Market desk so the chart/ticket focus the symbol.
 * (TV-style: search → chart, not random section.)
 */
export const getSuggestedSection = () => NAVIGATION_ROUTES.main;
