// STAVITEL_JS_APP: PmPodhozy
// STAVITEL_JS_OUT: pm-podhozy.js

	const STORAGE_SHOW_ALL_KEY = 'PM_SnipeShowAll';
	const STORAGE_MIN_PROFIT_FP_KEY = 'PM_SnipeMinProfitFp';
	const STORAGE_MIN_PROFIT_PCT_KEY = 'PM_SnipeMinProfitPct';
	const STORAGE_SOUND_ENABLED_KEY = 'PM_SnipeSoundEnabled';
	const DEFAULT_MIN_PROFIT_FP = 20;
	const DEFAULT_MIN_PROFIT_PCT = 3;
	const MAX_SAVED_INSPECTED = 2500;
	const STORAGE_GOLD_MODE_KEY = 'PM_PodhozyGoldMode';
	const STORAGE_GUILD_COPPER_MODE_KEY = 'PM_PodhozyGuildCopperMode';
	const STORAGE_MY_GOLD_MULT_KEY = 'PM_PodhozyMyGoldMult';
	const STORAGE_OWN_GOLD_MODE_KEY = 'PM_PodhozyOwnGoldMode';
	const STORAGE_OWN_COPPER_MODE_KEY = 'PM_PodhozyOwnCopperMode';
	const DEFAULT_MY_GOLD_MULT = 1.45;

	const playerMeta = new Map();
	const guildMemberIds = new Set();
	let guildRosterComplete = false;
	let myClanId = 0;
	let myClanName = '';
	let socialSaveTimer = null;

	let inspectedGbs = {};
	let knownSelfContribs = {};
	let inspectedLoadedWorld = null;

	let lastOverviewState = null;
	let showUnchangedIdle = false;
	let showOutOfRangeOpen = false;
	let ownTablePctCache = {};
	let ownTableSyncTimer = null;
	let manualTableOverrideGbKey = '';
	let guildReduceEnabledGbKey = '';
	let overviewFilterTimer = null;

	let sharedAudioCtx = null;
	let lastChimeTs = 0;
	let lastChimedPlayerId = null;
	let lastChimedKeys = new Set();

	function injectStyles() {
		if (document.getElementById('pm-podhozy-css')) return;
		const style = document.createElement('style');
		style.id = 'pm-podhozy-css';
		style.textContent = `
			#pm-snipe-box { margin: 6px 4px; border: 1px solid rgba(255, 196, 92, 0.5); border-radius: 5px; background: rgba(18, 13, 9, 0.88); font-size: 14px; line-height: 1.3; }
			.gbTier-gold #pm-snipe-box { border-color: rgba(250, 204, 21, 0.7); }
			#pm-snipe-box .pm-other-tips-bar { padding: 6px 10px; background: rgba(245, 158, 11, 0.24); border-bottom: 1px solid rgba(251, 191, 36, 0.45); color: #fef08a; font-size: 13px; font-weight: 700; cursor: pointer; }
			#pm-snipe-box .pm-other-tips-bar:hover { background: rgba(245, 158, 11, 0.36); color: #ffffff; }
			#pm-snipe-box .pm-snipe-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; background: rgba(255, 184, 77, 0.14); }
			#pm-snipe-box .pm-snipe-title { font-size: 15px; font-weight: 800; color: #ffd580; }
			#pm-snipe-box .pm-rel-badge, #pmSnipeOverviewBoxBody .pm-rel-badge, #pm-guild-box .pm-rel-badge { display: inline-block; padding: 2px 7px; margin-left: 5px; border-radius: 4px; font-size: 12px; font-weight: 700; background: rgba(255, 255, 255, 0.14); color: #f8fafc; }
			#pmSnipeOverviewBoxBody .pm-rel-badge.fav, #pm-guild-box .pm-rel-badge.fav { background: rgba(250, 204, 21, 0.26); border: 1px solid rgba(250, 204, 21, 0.65); color: #fef08a; }
			#pm-snipe-box .pm-snipe-bonus, #pm-guild-box .pm-snipe-bonus { margin-left: 5px; font-size: 12.5px; color: #e2e8f0; }
			#pm-snipe-box .pm-snipe-toggle-all { font-size: 12.5px !important; padding: 3px 9px !important; font-weight: 700; }
			#pm-snipe-box .pm-snipe-empty, #pm-guild-box .pm-snipe-empty { padding: 8px 10px; text-align: center; color: #e2e8f0; font-size: 13.5px; }
			#pm-snipe-box table.pm-snipe-table, #pm-guild-box table.pm-guild-table { width: 100%; margin: 0; border-collapse: collapse; }
			#pm-snipe-box table.pm-snipe-table thead th, #pm-guild-box table.pm-guild-table thead th { padding: 5px 8px; font-size: 12.5px; font-weight: 700; color: #cbd5e1; border-bottom: 1px solid rgba(255, 255, 255, 0.12); }
			#pm-snipe-box table.pm-snipe-table tbody td, #pm-guild-box table.pm-guild-table tbody td { padding: 6px 8px; font-size: 15px; vertical-align: middle; font-variant-numeric: tabular-nums; border-top: 1px solid rgba(255, 255, 255, 0.06); }
			#pm-snipe-box .pm-place-cell, #pm-guild-box .pm-place-cell { font-size: 15.5px; font-weight: 800; }
			#pm-snipe-box .pm-snipe-copy, #pmSnipeOverviewBoxBody .pm-ov-copy-btn { display: inline-block; min-width: 72px; padding: 4px 12px; border-radius: 5px; font-size: 16.5px; font-weight: 800; background: rgba(251, 191, 36, 0.2); border: 1.5px solid rgba(251, 191, 36, 0.75); color: #fef08a; cursor: pointer; text-align: center; user-select: none; }
			#pm-snipe-box .pm-snipe-copy:hover, #pmSnipeOverviewBoxBody .pm-ov-copy-btn:hover { background: rgba(251, 191, 36, 0.36); color: #ffffff; }
			#pm-snipe-box .pm-snipe-copy.copied, #pmSnipeOverviewBoxBody .pm-ov-copy-btn.copied { background: rgba(16, 185, 129, 0.42); border-color: #34d399; color: #ffffff; }
			#pm-snipe-box .pm-profit-val { font-size: 16.5px; font-weight: 800; }
			#pm-snipe-box .pm-profit-pos, #pmSnipeOverviewBoxBody .pm-profit-pos { color: #4ade80; }
			#pm-snipe-box .pm-profit-low { color: #fbbf24; }
			#pm-snipe-box .pm-profit-neg, #pmSnipeOverviewBoxBody .pm-profit-neg { color: #f87171; }

			/* Okno Kontrola VB souseda / pritele */
			#pmSnipeOverviewBoxBody { min-width: 420px; max-width: 485px; max-height: 74vh; overflow-y: auto; padding: 8px 10px; font-size: 14px; line-height: 1.35; }
			#pmSnipeOverviewBoxBody .pm-ov-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 7px 10px; border-radius: 6px; background: rgba(0, 0, 0, 0.42); border: 1px solid rgba(255, 196, 92, 0.45); margin-bottom: 6px; }
			#pmSnipeOverviewBoxBody .pm-ov-banner.fav-ally { border-color: rgba(250, 204, 21, 0.72); background: rgba(40, 30, 8, 0.55); }
			#pmSnipeOverviewBoxBody .pm-ov-player-name { font-size: 16.5px; font-weight: 800; color: #ffd580; }
			#pmSnipeOverviewBoxBody .pm-ov-clan { font-size: 12.5px; color: #cbd5e1; }
			#pmSnipeOverviewBoxBody .pm-ov-sound-btn { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 700; cursor: pointer; user-select: none; border: 1px solid rgba(255, 196, 92, 0.45); background: rgba(255, 184, 77, 0.16); color: #fef08a; margin-top: 3px; }
			#pmSnipeOverviewBoxBody .pm-ov-sound-btn.off { border-color: rgba(148, 163, 184, 0.35); background: rgba(255, 255, 255, 0.06); color: #94a3b8; }
			#pmSnipeOverviewBoxBody .pm-ov-sound-btn:hover { background: rgba(255, 184, 77, 0.3); color: #ffffff; }
			#pmSnipeOverviewBoxBody .pm-ov-filter-bar { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; padding: 5px 8px; margin-bottom: 6px; border-radius: 5px; background: rgba(255, 184, 77, 0.1); border: 1px solid rgba(255, 196, 92, 0.28); font-size: 12.5px; color: #e2e8f0; }
			#pmSnipeOverviewBoxBody .pm-ov-input { width: 58px; padding: 2px 5px; border-radius: 4px; border: 1px solid rgba(255, 196, 92, 0.55); background: rgba(0, 0, 0, 0.55); color: #ffd580; font-size: 13px; font-weight: 700; text-align: center; font-variant-numeric: tabular-nums; }
			#pmSnipeOverviewBoxBody .pm-ov-stats { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; font-size: 12.5px; color: #cbd5e1; margin-bottom: 7px; padding: 0 2px; }
			#pmSnipeOverviewBoxBody .pm-ov-card { background: rgba(255, 255, 255, 0.05); border: 1.5px solid rgba(255, 196, 92, 0.35); border-radius: 6px; padding: 7px 10px; margin-bottom: 6px; }
			#pmSnipeOverviewBoxBody .pm-ov-card.verified { border-color: #10b981; background: rgba(16, 185, 129, 0.1); }
			#pmSnipeOverviewBoxBody .pm-ov-card.hot { border-color: #f59e0b; }
			#pmSnipeOverviewBoxBody .pm-ov-card.watch { border-color: #38bdf8; background: rgba(56, 189, 248, 0.11); }
			#pmSnipeOverviewBoxBody .pm-ov-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; margin-bottom: 3px; }
			#pmSnipeOverviewBoxBody .pm-ov-gb-name { font-size: 15px; font-weight: 800; color: #f8fafc; }
			#pmSnipeOverviewBoxBody .pm-ov-tier-tag { display: inline-block; padding: 1px 5px; margin-left: 4px; border-radius: 3px; font-size: 11px; font-weight: 800; background: rgba(250, 204, 21, 0.25); border: 1px solid rgba(250, 204, 21, 0.6); color: #fef08a; vertical-align: middle; }
			#pmSnipeOverviewBoxBody .pm-ov-pill { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 11.5px; font-weight: 700; background: rgba(245, 158, 11, 0.25); border: 1px solid rgba(245, 158, 11, 0.55); color: #fde68a; }
			#pmSnipeOverviewBoxBody .pm-ov-pill.verified { background: rgba(16, 185, 129, 0.28); border-color: #34d399; color: #ecfdf5; }
			#pmSnipeOverviewBoxBody .pm-ov-pill.watch { background: rgba(56, 189, 248, 0.26); border: 1px solid rgba(56, 189, 248, 0.6); color: #e0f2fe; }
			#pmSnipeOverviewBoxBody .pm-ov-prog { font-size: 12.5px; color: #cbd5e1; margin-bottom: 5px; font-variant-numeric: tabular-nums; }
			#pmSnipeOverviewBoxBody .pm-ov-card-body { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
			#pmSnipeOverviewBoxBody .pm-ov-spots { font-size: 13.5px; font-weight: 700; color: #f1f5f9; font-variant-numeric: tabular-nums; }
			#pmSnipeOverviewBoxBody .pm-ov-btn-sub { display: block; font-size: 11.5px; font-weight: 700; margin-top: 1px; }
			#pmSnipeOverviewBoxBody .pm-ov-section-title { font-size: 12.5px; font-weight: 700; color: #ffd580; margin: 8px 0 4px; }
			#pmSnipeOverviewBoxBody .pm-ov-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 9px; margin-bottom: 4px; border-radius: 5px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); font-size: 13px; font-variant-numeric: tabular-nums; }
			#pmSnipeOverviewBoxBody .pm-ov-row.held { border-color: rgba(52, 211, 153, 0.55); background: rgba(16, 185, 129, 0.12); }
			#pmSnipeOverviewBoxBody .pm-ov-row.held-warn { border-color: rgba(251, 191, 36, 0.75); background: rgba(245, 158, 11, 0.16); }
			#pmSnipeOverviewBoxBody .pm-ov-collapse { width: 100%; text-align: left; padding: 5px 9px; margin-top: 5px; border-radius: 5px; background: rgba(255, 255, 255, 0.07); border: 1px solid rgba(255, 255, 255, 0.16); color: #e2e8f0; font-size: 12.5px; font-weight: 700; cursor: pointer; }
			#pmSnipeOverviewBoxBody .pm-ov-collapse:hover { background: rgba(255, 255, 255, 0.13); }
			#pmSnipeOverviewBoxBody .pm-ov-empty { padding: 10px; text-align: center; border-radius: 6px; background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(52, 211, 153, 0.4); color: #ecfdf5; font-size: 13.5px; font-weight: 700; margin-bottom: 6px; }

			/* Vlastni VB pojisteni + Cechovni nahoz + Hvezdickovy plny nahoz */
			#pm-own-box { box-sizing: border-box; margin: 5px 4px; border: 1.5px solid rgba(251, 191, 36, 0.6); border-radius: 5px; background: rgba(18, 13, 9, 0.92); font-size: 13.5px; line-height: 1.25; }
			.gbTier-gold #pm-own-box { border-color: rgba(250, 204, 21, 0.85); }
			#pm-own-box .pm-own-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 4px 8px; background: rgba(255, 184, 77, 0.12); border-bottom: 1px solid rgba(251, 191, 36, 0.22); }
			#pm-own-box .pm-own-main { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 5px 8px; }
			#pm-own-box .pm-own-left, #pm-own-box .pm-own-right { display: inline-flex; align-items: center; gap: 5px; flex-wrap: wrap; }
			#pm-own-box .pm-own-title { font-size: 13.5px; font-weight: 800; color: #ffd580; white-space: nowrap; }
			#pm-own-box .pm-own-pos-lbl { font-size: 12.5px; font-weight: 700; color: #fde68a; white-space: nowrap; }
			#pm-own-box .pm-own-status { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 12px; font-weight: 700; }
			#pm-own-box .pm-own-status.ok { background: rgba(16, 185, 129, 0.25); border: 1px solid #34d399; color: #ecfdf5; }
			#pm-own-box .pm-own-status.wait { background: rgba(245, 158, 11, 0.22); border: 1px solid rgba(251, 191, 36, 0.6); color: #fef08a; }
			#pm-own-box .pm-own-nahoz-btn { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 13px; font-weight: 800; background: rgba(56, 189, 248, 0.18); border: 1px solid rgba(56, 189, 248, 0.72); color: #e0f2fe; cursor: pointer; user-select: none; font-variant-numeric: tabular-nums; white-space: nowrap; }
			#pm-own-box .pm-own-nahoz-btn:hover { background: rgba(56, 189, 248, 0.34); color: #ffffff; }
			#pm-own-box .pm-own-action-lbl { font-size: 12.5px; font-weight: 700; color: #e2e8f0; white-space: nowrap; }
			#pm-own-box .pm-big-copy-btn { display: inline-block; min-width: 74px; padding: 3px 11px; border-radius: 5px; font-size: 16px; font-weight: 800; background: rgba(251, 191, 36, 0.24); border: 1.5px solid rgba(251, 191, 36, 0.88); color: #fef08a; cursor: pointer; text-align: center; user-select: none; font-variant-numeric: tabular-nums; white-space: nowrap; }
			#pm-own-box .pm-big-copy-btn:hover { background: rgba(251, 191, 36, 0.4); color: #ffffff; }
			#pm-own-box .pm-big-copy-btn.pm-wait-copy-btn { background: rgba(148, 163, 184, 0.14); border: 1px dashed rgba(203, 213, 225, 0.5); color: #cbd5e1; font-size: 14.5px; min-width: 64px; padding: 2px 9px; }
			#pm-own-box .pm-big-copy-btn.pm-wait-copy-btn:hover { background: rgba(251, 191, 36, 0.24); border-style: solid; border-color: rgba(251, 191, 36, 0.75); color: #fef08a; }
			#pm-own-box .pm-big-copy-btn.copied, #pm-own-box .pm-own-nahoz-btn.copied, #pm-guild-box .pm-guild-copy.copied { background: rgba(16, 185, 129, 0.45); border-color: #34d399; color: #ffffff; }
			.pm-gold-switch { display: inline-flex; align-items: center; gap: 3px; }
			.pm-gold-mult-btn { padding: 2px 6px; border-radius: 4px; font-size: 11.5px; font-weight: 700; background: rgba(255, 255, 255, 0.09); border: 1px solid rgba(250, 204, 21, 0.35); color: #e2e8f0; cursor: pointer; user-select: none; white-space: nowrap; }
			.pm-gold-mult-btn:hover { background: rgba(250, 204, 21, 0.22); color: #ffffff; }
			.pm-gold-mult-btn.active { background: rgba(250, 204, 21, 0.34); border-color: #facc15; color: #fef08a; font-weight: 800; }
			#pm-guild-box { box-sizing: border-box; margin: 6px 4px; border: 1px solid rgba(56, 189, 248, 0.55); border-radius: 5px; background: rgba(12, 18, 28, 0.9); font-size: 14px; line-height: 1.3; }
			#pm-guild-box.pm-ally-box { border-color: rgba(250, 204, 21, 0.68); background: rgba(24, 19, 10, 0.92); }
			.gbTier-gold #pm-guild-box { border-color: rgba(250, 204, 21, 0.78); }
			#pm-guild-box .pm-guild-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; padding: 6px 8px; background: rgba(56, 189, 248, 0.14); }
			#pm-guild-box.pm-ally-box .pm-guild-head { background: rgba(250, 204, 21, 0.14); }
			#pm-guild-box .pm-guild-title { font-size: 14.5px; font-weight: 800; color: #7dd3fc; }
			#pm-guild-box.pm-ally-box .pm-guild-title { color: #fde047; }
			#pm-guild-box .pm-guild-copy { display: inline-block; min-width: 76px; padding: 4px 12px; border-radius: 5px; font-size: 16.5px; font-weight: 800; background: rgba(56, 189, 248, 0.2); border: 1.5px solid rgba(56, 189, 248, 0.8); color: #e0f2fe; cursor: pointer; text-align: center; user-select: none; }
			#pm-guild-box.pm-ally-box .pm-guild-copy { background: rgba(250, 204, 21, 0.2); border-color: rgba(250, 204, 21, 0.82); color: #fef9c3; }
			#pm-guild-box .pm-guild-copy:hover { background: rgba(56, 189, 248, 0.36); color: #ffffff; }
			#pm-guild-box.pm-ally-box .pm-guild-copy:hover { background: rgba(250, 204, 21, 0.36); color: #ffffff; }
			#pm-guild-box .pm-reduced-note { display: block; font-size: 11px; font-weight: 700; color: #fde68a; margin-top: 1px; }
			#pm-guild-box .pm-sec-badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 12.5px; font-weight: 700; }
			#pm-guild-box .pm-sec-badge.safe { background: rgba(16, 185, 129, 0.24); border: 1px solid #34d399; color: #4ade80; }
			#pm-guild-box .pm-sec-badge.unsafe { background: rgba(239, 68, 68, 0.22); border: 1px solid rgba(248, 113, 113, 0.65); color: #fca5a5; }
			#pm-guild-box .pm-sec-badge.blocked { background: rgba(220, 38, 38, 0.3); border: 1px solid #f87171; color: #fecaca; }
			#pm-guild-box .pm-sec-badge.level { background: rgba(245, 158, 11, 0.25); border: 1px solid rgba(251, 191, 36, 0.7); color: #fde68a; }
			#pm-guild-box .pm-guild-chat-bar { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 4px 8px; background: rgba(15, 23, 42, 0.78); border-top: 1px solid rgba(56, 189, 248, 0.22); border-bottom: 1px solid rgba(56, 189, 248, 0.22); font-size: 12px; color: #e2e8f0; }
			#pm-guild-box .pm-chat-thread { font-weight: 700; color: #bae6fd; }
			#pm-guild-box .pm-chat-pill { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 11.5px; font-weight: 700; white-space: nowrap; }
			#pm-guild-box .pm-chat-pill.offer { background: rgba(56, 189, 248, 0.18); border: 1px solid rgba(56, 189, 248, 0.48); color: #e0f2fe; }
			#pm-guild-box .pm-chat-pill.batch { background: rgba(168, 85, 247, 0.22); border: 1px solid rgba(192, 132, 252, 0.55); color: #f3e8ff; }
			#pm-guild-box .pm-chat-pill.mine { background: rgba(16, 185, 129, 0.24); border: 1px solid #34d399; color: #d1fae5; }
			#pm-guild-box .pm-chat-pill.warn { background: rgba(245, 158, 11, 0.26); border: 1px solid #fbbf24; color: #fef08a; }
			#pm-guild-box .pm-chat-pill.muted { background: rgba(148, 163, 184, 0.14); border: 1px solid rgba(148, 163, 184, 0.32); color: #cbd5e1; }
			#pm-guild-box tr.pm-row-chat-mine { background: rgba(16, 185, 129, 0.18) !important; }
			#pm-guild-box tr.pm-row-chat-taken { background: rgba(245, 158, 11, 0.16) !important; }
			#pm-guild-box tr.pm-row-chat-unoffered { opacity: 0.62; }
			#pm-guild-box .pm-guild-copy.chat-warn { background: rgba(245, 158, 11, 0.24); border-color: #f59e0b; color: #fde68a; }
			#pm-guild-box .pm-guild-copy.chat-unoffered { background: rgba(100, 116, 139, 0.2); border-color: rgba(148, 163, 184, 0.45); color: #cbd5e1; }
			#pm-guild-box .pm-chat-note { display: block; font-size: 11.5px; font-weight: 700; margin-top: 2px; line-height: 1.2; }
			#pm-guild-box .pm-chat-note.mine { color: #6ee7b7; }
			#pm-guild-box .pm-chat-note.warn { color: #fcd34d; }
			#pm-guild-box .pm-chat-note.unoffered { color: #94a3b8; }
			#pm-guild-box .pm-overfund-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 5px 8px; background: linear-gradient(90deg, rgba(217, 119, 6, 0.34), rgba(180, 83, 9, 0.22)); border-top: 1px solid rgba(251, 191, 36, 0.58); border-bottom: 1px solid rgba(251, 191, 36, 0.58); }
			#pm-guild-box .pm-overfund-bar.active { background: linear-gradient(90deg, rgba(14, 116, 144, 0.34), rgba(15, 23, 42, 0.78)); border-top-color: rgba(56, 189, 248, 0.55); border-bottom-color: rgba(56, 189, 248, 0.55); }
			#pm-guild-box .pm-overfund-txt { font-size: 12.5px; font-weight: 800; color: #fef08a; line-height: 1.25; }
			#pm-guild-box .pm-overfund-bar.active .pm-overfund-txt { color: #bae6fd; }
			#pm-guild-box .pm-overfund-txt small { font-size: 11.5px; font-weight: 700; color: #fde68a; }
			#pm-guild-box .pm-overfund-bar.active .pm-overfund-txt small { color: #cbd5e1; }
			#pm-guild-box .pm-overfund-btn { padding: 3px 9px; border-radius: 4px; font-size: 12px; font-weight: 800; background: rgba(245, 158, 11, 0.32); border: 1.5px solid #fbbf24; color: #fffbeb; cursor: pointer; user-select: none; white-space: nowrap; }
			#pm-guild-box .pm-overfund-btn:hover { background: rgba(245, 158, 11, 0.5); color: #ffffff; }
			#pm-guild-box .pm-overfund-btn.active { background: rgba(56, 189, 248, 0.24); border-color: #38bdf8; color: #e0f2fe; }
			#pm-guild-box .pm-overfund-btn.active:hover { background: rgba(56, 189, 248, 0.4); color: #ffffff; }
		`;
		(document.head || document.documentElement).appendChild(style);
	}

	function getMinProfitSettings() {
		const rawFp = FH.Storage.getItem(STORAGE_MIN_PROFIT_FP_KEY);
		const rawPct = FH.Storage.getItem(STORAGE_MIN_PROFIT_PCT_KEY);
		let minFp = rawFp !== null ? parseInt(rawFp, 10) : DEFAULT_MIN_PROFIT_FP;
		let minPct = rawPct !== null ? parseFloat(String(rawPct).replace(',', '.')) : DEFAULT_MIN_PROFIT_PCT;
		if (Number.isNaN(minFp) || minFp < 0) minFp = DEFAULT_MIN_PROFIT_FP;
		if (Number.isNaN(minPct) || minPct < 0) minPct = DEFAULT_MIN_PROFIT_PCT;
		return { minFp, minPct };
	}

	function meetsOverviewThreshold(depositFp, profitFp, minFp, minPct) {
		if (profitFp <= 0) return false;
		const reqByPct = depositFp > 0 ? Math.ceil(depositFp * (minPct / 100)) : 0;
		const reqProfit = Math.max(minFp, reqByPct);
		return profitFp >= reqProfit;
	}

	function computeMaxTargetForLimit(grossReward, minFp, minPct) {
		if (grossReward <= 0) return 0;
		let maxX = Math.min(grossReward - minFp, Math.floor((grossReward * 100) / (100 + minPct)));
		while (maxX > 0 && !meetsOverviewThreshold(maxX, grossReward - maxX, minFp, minPct)) {
			maxX--;
		}
		return Math.max(0, maxX);
	}

	function isSnipeSoundEnabled() {
		return FH.Storage.getItem(STORAGE_SOUND_ENABLED_KEY) !== 'false';
	}

	function setSnipeSoundEnabled(enabled) {
		FH.Storage.setItem(STORAGE_SOUND_ENABLED_KEY, enabled ? 'true' : 'false');
	}

	function playSnipeChime(forcePlay) {
		if (!forcePlay && !isSnipeSoundEnabled()) return;
		const nowMs = Date.now();
		if (!forcePlay && (nowMs - lastChimeTs) < 650) return;
		lastChimeTs = nowMs;
		try {
			const AudioCtx = window.AudioContext || window.webkitAudioContext;
			if (!AudioCtx) return;
			if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
				sharedAudioCtx = new AudioCtx();
			}
			if (sharedAudioCtx.state === 'suspended') {
				sharedAudioCtx.resume().catch(() => {});
			}
			const t0 = sharedAudioCtx.currentTime;
			const notes = [
				{ freq: 1046.5, start: 0, dur: 0.14, peak: 0.15 },
				{ freq: 1318.5, start: 0.085, dur: 0.24, peak: 0.18 }
			];
			for (const n of notes) {
				const osc = sharedAudioCtx.createOscillator();
				const gain = sharedAudioCtx.createGain();
				osc.type = 'triangle';
				osc.frequency.setValueAtTime(n.freq, t0 + n.start);
				gain.gain.setValueAtTime(0.0001, t0 + n.start);
				gain.gain.exponentialRampToValueAtTime(n.peak, t0 + n.start + 0.015);
				gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.start + n.dur);
				osc.connect(gain);
				gain.connect(sharedAudioCtx.destination);
				osc.start(t0 + n.start);
				osc.stop(t0 + n.start + n.dur + 0.02);
			}
		} catch (_) {}
	}

	function closeOverviewWindowIfOpen() {
		if ($('#pmSnipeOverviewBox').length > 0) {
			FH.HTML.CloseOpenBox('pmSnipeOverviewBox');
		}
	}
