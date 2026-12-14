export type Section = {
  slug: string;
  title: string;
  description: string;
  planned: string[];
  phase: number;
};

export const sections: Section[] = [
  { slug: "forex", title: "Forex", description: "Major, minor and exotic currency pairs with individual currency strength.", planned: ["Major pairs", "Minor pairs", "Exotic pairs", "USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"], phase: 2 },
  { slug: "crypto", title: "Crypto", description: "Bitcoin, Ethereum and major altcoins with market capitalisation, volume and dominance.", planned: ["Bitcoin", "Ethereum", "Major altcoins", "Trending coins", "Market cap", "Volume", "Dominance"], phase: 2 },
  { slug: "stocks", title: "Stocks", description: "US, European and Asian equities across major sectors.", planned: ["US stocks", "European stocks", "Asian stocks", "Technology", "Financials", "Energy", "Other sectors"], phase: 2 },
  { slug: "indices", title: "Indices", description: "Major global stock indices.", planned: ["S&P 500", "NASDAQ 100", "Dow Jones", "DAX 40", "FTSE 100", "Nikkei 225"], phase: 2 },
  { slug: "commodities", title: "Commodities", description: "Metals, energy and other commodities.", planned: ["Gold", "Silver", "Crude oil", "Natural gas"], phase: 2 },
  { slug: "analysis", title: "Signal Analysis", description: "Runs the VANTAGE engine on real candles and explains every signal.", planned: ["Signal", "Multi-timeframe alignment", "Evidence", "Conflicting evidence"], phase: 3 },
  { slug: "trend-scanner", title: "Trend Scanner", description: "Finds the clearest trends across supported assets and timeframes, ranked by trend strength and data quality.", planned: ["Strong trends", "Emerging trends", "Weakening trends", "Reversals", "Consolidation", "Breakouts"], phase: 3 },
  { slug: "market-opportunities", title: "Market Opportunities", description: "Opportunities grouped by the five signal levels, each with reasons and conflicting factors.", planned: ["Extreme Buy", "Buy", "Wait / Monitor", "Sell", "Extreme Sell"], phase: 3 },
  { slug: "ai-analyst", title: "AI Analyst", description: "Market analysis assistant that answers only from retrieved data and labels what is verified, calculated, interpreted or forecast.", planned: ["Explain signals", "Compare pairs", "Interpret indicators", "Summarise conditions"], phase: 4 },
  { slug: "economic-calendar", title: "Economic Calendar", description: "Economic events from an authorised provider, shown in your timezone (default Africa/Kigali).", planned: ["High impact", "Medium impact", "Low impact", "Countdowns", "Actual vs forecast"], phase: 4 },
  { slug: "strategy-library", title: "Strategy Library", description: "Price action, smart money, trend, momentum and breakout strategies with transparent setups.", planned: ["Price action", "Smart money concepts", "Trend trading", "Momentum", "Volatility breakouts"], phase: 4 },
  { slug: "backtesting", title: "Backtesting", description: "Historical simulation of strategies. Results are historical, not a guarantee of future performance.", planned: ["Asset", "Timeframe", "Strategy", "Date range", "Win rate", "Drawdown", "Profit factor"], phase: 6 },
  { slug: "risk-calculator", title: "Risk Calculator", description: "Position size, risk-to-reward and potential profit and loss. Results depend on instrument specifications and account currency.", planned: ["Account balance", "Risk %", "Entry", "Stop-loss", "Take-profit", "Position size"], phase: 6 },
  { slug: "trading-journal", title: "Trading Journal", description: "Record trades, reasoning, outcomes, notes and screenshots.", planned: ["Entry and exit", "Strategy", "Reason", "Outcome", "Notes", "Screenshots"], phase: 5 },
  { slug: "watchlists", title: "Watchlists", description: "Save favourite assets and group them into watchlists.", planned: ["Favourites", "Custom lists"], phase: 5 },
  { slug: "settings", title: "Settings", description: "Timezone, theme, experience mode and dashboard preferences.", planned: ["Timezone", "Light or dark mode", "Beginner or advanced mode", "Dashboard layout"], phase: 5 },
];
