/*
 * PM Podhozy + Kontrola vsech VB souseda/pritele (100% zamek mimo cech)
 * Samostatny zasuvny modul pro Forge Hammer
 * © 2026 Created by Pavel Mareš
 */
(function () {
	if (globalThis.__PM_PODHOZY_LOADED__) return;
	globalThis.__PM_PODHOZY_LOADED__ = true;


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


	function getWorldCode() {
		return (FH && FH.World) ? FH.World : window.location.hostname.split('.')[0];
	}

	function getWorldGuildStorageKey() { return 'PM_Podhozy_Guild_' + getWorldCode(); }
	function getWorldSocialStorageKey() { return 'PM_Podhozy_Social_' + getWorldCode(); }
	function getInspectedStorageKey() { return 'PM_Podhozy_Inspected_' + getWorldCode(); }
	function getContribsStorageKey() { return 'PM_Podhozy_SelfContribs_' + getWorldCode(); }

	function ensureInspectedLoaded() {
		const w = getWorldCode();
		if (inspectedLoadedWorld === w) return;
		inspectedLoadedWorld = w;
		inspectedGbs = {};
		knownSelfContribs = {};
		try { const p = JSON.parse(FH.Storage.getItem(getInspectedStorageKey()) || 'null'); if (p && typeof p === 'object') inspectedGbs = p; } catch (_) {}
		try { const c = JSON.parse(FH.Storage.getItem(getContribsStorageKey()) || 'null'); if (c && typeof c === 'object') knownSelfContribs = c; } catch (_) {}
	}

	function saveInspectedGbs() {
		try {
			const keys = Object.keys(inspectedGbs);
			if (keys.length > MAX_SAVED_INSPECTED) {
				keys.sort((a, b) => (inspectedGbs[b]?.ts || 0) - (inspectedGbs[a]?.ts || 0));
				const trimmed = {};
				for (let i = 0; i < MAX_SAVED_INSPECTED; i++) trimmed[keys[i]] = inspectedGbs[keys[i]];
				inspectedGbs = trimmed;
			}
			FH.Storage.setItem(getInspectedStorageKey(), JSON.stringify(inspectedGbs));
		} catch (_) {}
	}

	function saveKnownSelfContribs() {
		try { FH.Storage.setItem(getContribsStorageKey(), JSON.stringify(knownSelfContribs)); } catch (_) {}
	}

	function loadSavedGuildCache() {
		try {
			const raw = FH.Storage.getItem(getWorldGuildStorageKey());
			if (!raw) return;
			const parsed = JSON.parse(raw);
			if (parsed && typeof parsed === 'object') {
				if (typeof parsed.clanId === 'number') myClanId = parsed.clanId;
				if (typeof parsed.clanName === 'string' && parsed.clanName) myClanName = parsed.clanName;
				if (Array.isArray(parsed.memberIds)) {
					for (const id of parsed.memberIds) { const n = parseInt(id, 10); if (n > 0) guildMemberIds.add(n); }
				}
				if (parsed.complete === true && guildMemberIds.size > 0) guildRosterComplete = true;
			}
		} catch (_) {}
	}

	function saveGuildCache() {
		try {
			FH.Storage.setItem(getWorldGuildStorageKey(), JSON.stringify({
				clanId: myClanId, clanName: myClanName, complete: guildRosterComplete, memberIds: Array.from(guildMemberIds)
			}));
		} catch (_) {}
	}

	function loadSavedSocialCache() {
		try {
			const raw = FH.Storage.getItem(getWorldSocialStorageKey());
			if (!raw) return;
			const parsed = JSON.parse(raw);
			if (!parsed || typeof parsed !== 'object') return;
			if (typeof parsed.clanId === 'number' && parsed.clanId > 0 && !myClanId) myClanId = parsed.clanId;
			if (typeof parsed.clanName === 'string' && parsed.clanName && !myClanName) myClanName = parsed.clanName;
			if (parsed.players && typeof parsed.players === 'object') {
				for (const [k, v] of Object.entries(parsed.players)) {
					const pid = parseInt(k, 10);
					if (!pid || !v || typeof v !== 'object') continue;
					playerMeta.set(pid, { name: v.name || '', isSelf: Boolean(v.isSelf), isNeighbor: Boolean(v.isNeighbor), isFriend: Boolean(v.isFriend), isGuildMember: typeof v.isGuildMember === 'boolean' ? v.isGuildMember : undefined, clanId: typeof v.clanId === 'number' ? v.clanId : null, clanName: v.clanName || '' });
				}
			}
		} catch (_) {}
	}

	function scheduleSaveSocialCache() {
		if (socialSaveTimer) return;
		socialSaveTimer = setTimeout(() => {
			socialSaveTimer = null;
			try {
				const outPlayers = {};
				for (const [pid, meta] of playerMeta.entries()) {
					if (meta.isSelf || meta.isNeighbor || meta.isFriend || meta.isGuildMember !== undefined) outPlayers[pid] = meta;
				}
				FH.Storage.setItem(getWorldSocialStorageKey(), JSON.stringify({ clanId: myClanId, clanName: myClanName, players: outPlayers }));
			} catch (_) {}
		}, 300);
	}

	function syncPlayerFromFHDict(pid) {
		const d = FH.Players?.Dict?.[pid];
		if (!d) return;
		const prev = playerMeta.get(pid) || { name: '', isSelf: false, isNeighbor: false, isFriend: false, isGuildMember: undefined, clanId: null, clanName: '' };
		if (d.PlayerName && !prev.name) prev.name = String(d.PlayerName).trim();
		if (d.IsSelf === true) prev.isSelf = true;
		if (d.IsNeighbor === true) prev.isNeighbor = true;
		if (d.IsFriend === true) prev.isFriend = true;
		if (d.IsGuildMember === true) { prev.isGuildMember = true; guildMemberIds.add(pid); }
		else if (d.IsGuildMember === false && prev.isGuildMember === undefined) prev.isGuildMember = false;
		if (d.ClanId !== undefined && d.ClanId !== null && !Number.isNaN(parseInt(d.ClanId, 10))) prev.clanId = parseInt(d.ClanId, 10);
		if (d.ClanName && !prev.clanName) prev.clanName = String(d.ClanName).trim();
		if ((prev.isSelf || pid === FH.Player?.ID) && prev.clanName && !myClanName) myClanName = prev.clanName;
		playerMeta.set(pid, prev);
	}

	function syncAllFromFHDict() {
		if (FH.Guild?.ID && !myClanId && !Number.isNaN(parseInt(FH.Guild.ID, 10))) myClanId = parseInt(FH.Guild.ID, 10);
		const dict = FH.Players?.Dict;
		if (!dict || typeof dict !== 'object') return;
		for (const k of Object.keys(dict)) { const pid = parseInt(k, 10); if (pid > 0) syncPlayerFromFHDict(pid); }
	}

	function copyFpToClipboard(val) {
		const str = String(val ?? '').replace(/[^\d]/g, '');
		if (!str) return;
		try { if (FH.helper?.str?.copyToClipboardLegacy) { FH.helper.str.copyToClipboardLegacy(str); return; } } catch (_) {}
		try { navigator.clipboard.writeText(str); } catch (_) {}
	}

	function safeUpdateFHDict(p) {
		if (!p || p.player_id === undefined || !FH.Main || typeof FH.Main.UpdatePlayerDictCore !== 'function') return;
		try {
			const safeCopy = p.clan === null ? Object.assign({}, p, { clan: undefined }) : p;
			FH.Main.UpdatePlayerDictCore(safeCopy);
		} catch (_) {}
	}

	function recordPlayerObj(p, listHint, sourceMode = 'social') {
		if (!p || typeof p !== 'object') return;
		const pid = parseInt(p.player_id ?? p.id, 10);
		if (!pid || Number.isNaN(pid) || pid <= 0) return;
		if (sourceMode === 'social' || sourceMode === 'overview') safeUpdateFHDict(p);

		const prev = playerMeta.get(pid) || { name: '', isSelf: false, isNeighbor: false, isFriend: false, isGuildMember: undefined, clanId: null, clanName: '' };
		if (typeof p.name === 'string' && p.name.trim()) prev.name = p.name.trim();
		if (p.is_self === true || pid === FH.Player?.ID) prev.isSelf = true;

		if (sourceMode === 'social') {
			if (p.is_neighbor === true || listHint === 'neighbor') prev.isNeighbor = true;
			else if (p.is_neighbor === false) prev.isNeighbor = false;
			if (p.is_friend === true || listHint === 'friend') prev.isFriend = true;
			else if (p.is_friend === false) prev.isFriend = false;
			if (p.is_guild_member === true || listHint === 'guild') { prev.isGuildMember = true; guildMemberIds.add(pid); }
			else if (p.is_guild_member === false) { prev.isGuildMember = false; guildMemberIds.delete(pid); if (typeof guildChatParticipantIds !== 'undefined') guildChatParticipantIds.delete(pid); }
		} else if (sourceMode === 'overview') {
			if (p.is_neighbor === true) prev.isNeighbor = true;
			if (p.is_friend === true) prev.isFriend = true;
			if (p.is_guild_member === true) { prev.isGuildMember = true; guildMemberIds.add(pid); }
			else if (p.is_guild_member === false && prev.isGuildMember !== true) { prev.isGuildMember = false; if (typeof guildChatParticipantIds !== 'undefined') guildChatParticipantIds.delete(pid); }
		} else {
			if (p.is_neighbor === true) prev.isNeighbor = true;
			if (p.is_friend === true) prev.isFriend = true;
			if (p.is_guild_member === true) { prev.isGuildMember = true; guildMemberIds.add(pid); }
		}

		let cid = null;
		if (p.clan_id !== undefined) cid = (p.clan_id === null || p.clan_id === '') ? 0 : parseInt(p.clan_id, 10);
		else if (p.clan && typeof p.clan === 'object' && p.clan.id !== undefined) cid = (p.clan.id === null || p.clan.id === '') ? 0 : parseInt(p.clan.id, 10);
		else if ('clan' in p && p.clan === null) cid = 0;

		if (cid !== null && !Number.isNaN(cid)) {
			if (sourceMode === 'social') prev.clanId = cid;
			else if (sourceMode === 'overview') { if (cid > 0 || prev.clanId === null) prev.clanId = cid; }
			else if (cid > 0) prev.clanId = cid;
		}

		const cname = (p.clan && typeof p.clan.name === 'string') ? p.clan.name.trim() : (typeof p.clan_name === 'string' ? p.clan_name.trim() : '');
		if (cname) prev.clanName = cname;
		else if (sourceMode === 'social' && prev.clanId === 0) prev.clanName = '';

		if (prev.isSelf && prev.clanName) myClanName = prev.clanName;
		else if (prev.isGuildMember === true && prev.clanName && !myClanName) myClanName = prev.clanName;
		if (prev.isSelf && prev.clanId !== null && prev.clanId > 0 && !myClanId) myClanId = prev.clanId;

		playerMeta.set(pid, prev);
		scheduleSaveSocialCache();
	}

	function extractPlayerArray(raw) {
		if (!raw) return [];
		if (Array.isArray(raw)) return raw;
		if (typeof raw === 'object') {
			if (Array.isArray(raw.friends)) return raw.friends;
			if (Array.isArray(raw.neighbours)) return raw.neighbours;
			if (Array.isArray(raw.neighbors)) return raw.neighbors;
			if (Array.isArray(raw.players)) return raw.players;
			return Object.values(raw).filter(x => x && typeof x === 'object' && (x.player_id !== undefined || x.id !== undefined));
		}
		return [];
	}

	function updateSocialGroupList(rawList, groupType) {
		const arr = extractPlayerArray(rawList);
		if (arr.length === 0) return;
		for (const meta of playerMeta.values()) {
			if (groupType === 'neighbor') meta.isNeighbor = false;
			else if (groupType === 'friend') meta.isFriend = false;
		}
		for (const p of arr) recordPlayerObj(p, groupType, 'social');
		scheduleSaveSocialCache();
	}

	function replaceFullGuildRoster(membersList, clanIdVal, clanNameVal) {
		const arr = extractPlayerArray(membersList);
		if (arr.length === 0) return;
		for (const meta of playerMeta.values()) {
			if (meta.isGuildMember === true && !meta.isSelf) meta.isGuildMember = false;
		}
		guildMemberIds.clear();
		if (FH.Player && FH.Player.ID > 0) guildMemberIds.add(FH.Player.ID);
		if (typeof clanIdVal === 'number' && !Number.isNaN(clanIdVal)) myClanId = clanIdVal;
		if (typeof clanNameVal === 'string' && clanNameVal.trim()) myClanName = clanNameVal.trim();
		for (const m of arr) {
			recordPlayerObj(m, 'guild', 'social');
			const pid = parseInt(m?.player_id ?? m?.id, 10);
			if (pid > 0) guildMemberIds.add(pid);
		}
		guildRosterComplete = true;
		saveGuildCache();
		scheduleSaveSocialCache();
	}

	function evaluateOwnerRelation(ownerId, allowOpenGbFallback) {
		const pid = parseInt(ownerId, 10);
		if (!pid || pid === FH.Player?.ID) return { allowed: false, reason: 'self' };
		syncPlayerFromFHDict(pid);

		const activeGuildId = parseInt(FH.Guild?.ID, 10) || myClanId || 0;
		const dictEntry = FH.Players?.Dict?.[pid];
		const metaEntry = playerMeta.get(pid);

		if (dictEntry?.IsSelf === true || metaEntry?.isSelf === true) return { allowed: false, reason: 'self' };
		if (dictEntry?.IsGuildMember === true || metaEntry?.isGuildMember === true) return { allowed: false, reason: 'guild' };

		const knownClanId = metaEntry?.clanId ?? (dictEntry?.ClanId !== undefined && dictEntry?.ClanId !== null ? parseInt(dictEntry.ClanId, 10) : null);
		if (activeGuildId > 0 && knownClanId !== null && !Number.isNaN(knownClanId) && knownClanId === activeGuildId) return { allowed: false, reason: 'guild' };

		const knownClanName = String(metaEntry?.clanName || dictEntry?.ClanName || '').trim();
		if (myClanName && knownClanName && knownClanName.toLowerCase() === myClanName.toLowerCase()) return { allowed: false, reason: 'guild' };

		const differentClanNameConfirmed = Boolean(myClanName && knownClanName && knownClanName.toLowerCase() !== myClanName.toLowerCase());
		const differentClanIdConfirmed = Boolean(activeGuildId > 0 && knownClanId !== null && !Number.isNaN(knownClanId) && knownClanId > 0 && knownClanId !== activeGuildId);
		const explicitNotInGuild = (dictEntry?.IsGuildMember === false) || (metaEntry?.isGuildMember === false);

		if (dictEntry?.IsGuildMember !== false && !differentClanNameConfirmed && !differentClanIdConfirmed && typeof guildChatParticipantIds !== 'undefined' && guildChatParticipantIds.has(pid)) {
			return { allowed: false, reason: 'guild_cached' };
		}
		if (!explicitNotInGuild && guildMemberIds.has(pid)) return { allowed: false, reason: 'guild_cached' };

		const isFav = isFavoritePlayer(pid);
		const isNeighbor = (dictEntry?.IsNeighbor === true) || (metaEntry?.isNeighbor === true);
		const isFriend = (dictEntry?.IsFriend === true) || (metaEntry?.isFriend === true);
		if (!isFav && !isNeighbor && !isFriend && !allowOpenGbFallback) return { allowed: false, reason: 'not_neighbor_or_friend' };

		const differentClanConfirmed = activeGuildId === 0 || explicitNotInGuild ||
			(knownClanId !== null && !Number.isNaN(knownClanId) && knownClanId !== activeGuildId) ||
			differentClanNameConfirmed || ((FH.Players?.GuildUpdated === true || guildRosterComplete) && !guildMemberIds.has(pid));

		if (!differentClanConfirmed && !isFav && !allowOpenGbFallback) return { allowed: false, reason: 'guild_unverified' };

		const playerName = metaEntry?.name || dictEntry?.PlayerName || `Hr\u00e1\u010d #${pid}`;
		const baseRel = (isNeighbor && isFriend)
			? 'Soused \u00b7 P\u0159\u00edtel'
			: (isNeighbor ? 'Soused' : (isFriend ? 'P\u0159\u00edtel' : 'Mimo cech'));
		return {
			allowed: true, playerId: pid, playerName, clanName: knownClanName,
			isNeighbor, isFriend, isFavorite: isFav,
			relationLabel: isFav ? `\u2605 ${baseRel}` : baseRel
		};
	}

	function extractMatchingRequestData(postData, methodName) {
		if (!postData) return null;
		if (Array.isArray(postData)) {
			const hit = postData.find(x => x && x.requestMethod === methodName) || postData[0];
			return hit?.requestData || null;
		}
		return typeof postData === 'object' ? (postData.requestData || null) : null;
	}

	function setupNetworkTrackers() {
		loadSavedGuildCache();
		loadSavedSocialCache();
		ensureInspectedLoaded();
		syncAllFromFHDict();
		setupGuildChatTrackers();

		window.addEventListener('forgehammer#StartUpDone', () => { syncAllFromFHDict(); }, { once: true, passive: true });
		FH.proxy.addHandler('GuildBattlegroundService', 'getBattleground', closeOverviewWindowIfOpen);
		FH.proxy.addHandler('GuildExpeditionService', 'getOverview', closeOverviewWindowIfOpen);
		FH.proxy.addHandler('GuildRaidsService', 'getState', closeOverviewWindowIfOpen);

		FH.proxy.addHandler('StartupService', 'getData', (data) => {
			const resp = data?.responseData;
			if (!resp) return;
			const ud = resp.user_data;
			if (ud) {
				const cid = parseInt(ud.clan_id, 10);
				if (!Number.isNaN(cid)) {
					if (myClanId !== cid && cid !== 0) { guildMemberIds.clear(); guildRosterComplete = false; }
					myClanId = cid;
					if (cid === 0) { guildMemberIds.clear(); guildRosterComplete = true; }
				}
				const cname = ud.clan_name || ud.clan?.name || '';
				if (cname) myClanName = String(cname).trim();
			}
			const sList = extractPlayerArray(resp.socialbar_list);
			if (sList.length > 0) {
				if (sList.every(x => x && (x.is_guild_member === true || x.is_self === true))) {
					replaceFullGuildRoster(sList, myClanId, myClanName);
				} else {
					let addedAnyGuild = false;
					for (const p of sList) {
						recordPlayerObj(p, null, 'social');
						if (p && p.is_guild_member === true) addedAnyGuild = true;
					}
					if (addedAnyGuild) saveGuildCache();
				}
			}
			scheduleSaveSocialCache();
		});

		FH.proxy.addHandler('OtherPlayerService', 'visitPlayer', (data) => {
			const norm = normalizeOverviewFromCityVisit(data?.responseData);
			if (norm) setTimeout(() => handleIncomingOverview(norm, 'visit'), 60);
		});

		FH.proxy.addHandler('OtherPlayerService', 'all', (data) => {
			const method = data?.requestMethod;
			const resp = data?.responseData;
			if (!resp) return;
			if (method === 'getNeighborList') updateSocialGroupList(resp, 'neighbor');
			else if (method === 'getFriendsList') updateSocialGroupList(resp, 'friend');
			else if (method === 'getClanMemberList') replaceFullGuildRoster(resp, FH.Guild?.ID || myClanId, myClanName);
			else if (method === 'getSocialList' && typeof resp === 'object') {
				if (resp.neighbours || resp.neighbors) updateSocialGroupList(resp.neighbours || resp.neighbors, 'neighbor');
				if (resp.friends) updateSocialGroupList(resp.friends, 'friend');
				if (resp.guildMembers) replaceFullGuildRoster(resp.guildMembers, FH.Guild?.ID || myClanId, myClanName);
			}
		});

		FH.proxy.addHandler('FriendService', 'deleteFriend', (data) => {
			const fid = parseInt(data?.responseData, 10);
			if (fid > 0 && playerMeta.has(fid)) { playerMeta.get(fid).isFriend = false; scheduleSaveSocialCache(); }
		});

		FH.proxy.addHandler('ClanService', 'all', (data) => {
			const resp = data?.responseData;
			if (!resp || typeof resp !== 'object') return;
			const cid = parseInt(resp.id ?? resp.clan_id, 10);
			const activeGuildId = parseInt(FH.Guild?.ID, 10) || myClanId || 0;
			if ((data.requestMethod === 'getOwnClanData' || (activeGuildId > 0 && cid === activeGuildId)) && Array.isArray(resp.members)) {
				replaceFullGuildRoster(resp.members, cid, resp.name || myClanName);
			}
		});

		FH.proxy.addHandler('GreatBuildingsService', 'getOtherPlayerOverview', (data, postData) => {
			const reqArgs = extractMatchingRequestData(postData, 'getOtherPlayerOverview');
			const norm = normalizeOverviewFromGbList(data?.responseData, reqArgs?.[0]);
			if (norm) {
				setTimeout(() => handleIncomingOverview(norm, 'overview'), 30);
			}
		});

		FH.proxy.addHandler('GreatBuildingsService', 'all', (data, postData) => {
			const m = data?.requestMethod;
			if (m === 'getContributions' && Array.isArray(data?.responseData)) {
				syncTownHallContributions(data.responseData);
				return;
			}
			let rankings = null;
			if (m === 'getConstruction') rankings = data.responseData?.rankings;
			else if (m === 'getConstructionRanking' || m === 'contributeForgePoints') {
				rankings = Array.isArray(data.responseData) ? data.responseData : data.responseData?.rankings;
			}
			if (Array.isArray(rankings)) {
				for (const r of rankings) { if (r && r.player) recordPlayerObj(r.player, null, 'ranking'); }
			}
			if (m === 'getConstruction' || m === 'contributeForgePoints' || m === 'getConstructionRanking') {
				const reqArgs = extractMatchingRequestData(postData, m);
				const reqEntityId = parseInt(reqArgs?.[0], 10) || 0;
				const reqOwnerId = parseInt(reqArgs?.[1], 10) || 0;
				if (reqOwnerId) {
					const relCheck = evaluateOwnerRelation(reqOwnerId);
					if (isFavoritePlayer(reqOwnerId) || (!relCheck.allowed && (relCheck.reason === 'self' || relCheck.reason === 'guild' || relCheck.reason === 'guild_cached'))) {
						closeOverviewWindowIfOpen();
					}
				}
				if (Array.isArray(rankings) && reqEntityId > 0 && reqOwnerId > 0) {
					tryDirectGbSnapshotFromNetwork(reqOwnerId, reqEntityId, reqArgs, data.responseData, rankings);
				}
				const syncUi = () => {
					const curEnt = FH.Main?.CurrentGB?.Entity;
					if (curEnt && (!reqEntityId || parseInt(curEnt.id, 10) === reqEntityId)) computeSnipeData(true);
					if ($('#OwnPartBoxBody').length > 0) renderIntoOwnPartBox();
				};
				setTimeout(syncUi, 70);
				setTimeout(syncUi, 240);
			}
		});

		const syncOpenEntity = (payload) => {
			const curEnt = FH.Main?.CurrentGB?.Entity;
			if (!curEnt) return;
			const list = Array.isArray(payload) ? payload : (payload && typeof payload === 'object' ? [payload] : []);
			for (const item of list) {
				if (!item || parseInt(item.id, 10) !== parseInt(curEnt.id, 10)) continue;
				if (item.max_level !== undefined) curEnt.max_level = item.max_level;
				if (item.level !== undefined) curEnt.level = item.level;
				if (item.state && typeof item.state === 'object') curEnt.state = Object.assign(curEnt.state || {}, item.state);
				if ($('#OwnPartBoxBody').length > 0) setTimeout(renderIntoOwnPartBox, 45);
			}
		};
		FH.proxy.addHandler('CityMapService', 'updateEntity', (d) => syncOpenEntity(d?.responseData));
		FH.proxy.addHandler('CityMapService', 'reset', (d) => syncOpenEntity(d?.responseData));
		FH.proxy.addHandler('BlueprintService', 'unlockLevel', (d) => {
			syncOpenEntity(d?.responseData);
			if ($('#OwnPartBoxBody').length > 0) setTimeout(renderIntoOwnPartBox, 60);
		});
		if (typeof FH.proxy.addWsHandler === 'function') {
			FH.proxy.addWsHandler('CityMapService', 'updateEntity', (d) => syncOpenEntity(d?.responseData));
		}
	}


	function isFavoritePlayer(playerId) {
		const pid = parseInt(playerId, 10);
		if (!pid || Number.isNaN(pid) || pid === parseInt(FH.Player?.ID, 10)) return false;
		try {
			if (typeof Parts !== 'undefined' && typeof Parts.IsFavorite === 'function') {
				return Boolean(Parts.IsFavorite(pid));
			}
			const saved = JSON.parse(FH.Storage.getItem('CalculatorFavoritePlayers') || '[]');
			return Array.isArray(saved) && saved.some(x => parseInt(x, 10) === pid);
		} catch (_) {
			return false;
		}
	}

	function resolveBuildingName(cityEntityId, fallbackName) {
		if (fallbackName && typeof fallbackName === 'string' && fallbackName.trim()) return fallbackName.trim();
		return FH.Main?.CityEntities?.[cityEntityId]?.name || cityEntityId || 'VB';
	}

	function syncTownHallContributions(listArr) {
		if (!Array.isArray(listArr)) return;
		ensureInspectedLoaded();
		const nextMap = {};
		const nowTs = Date.now();

		for (const item of listArr) {
			if (!item || typeof item !== 'object') continue;
			if (item.player) recordPlayerObj(item.player, null, 'ranking');
			const ownerId = parseInt(item.player?.player_id, 10);
			const entityId = parseInt(item.entity_id ?? item.entityId, 10);
			const cityEntityId = item.city_entity_id || item.cityentity_id || '';
			const gbName = item.name || resolveBuildingName(cityEntityId, '');
			const level = parseInt(item.level ?? item.current_level, 10) || 0;
			const selfFp = parseInt(item.forge_points ?? item.self_fp, 10) || 0;
			const rankVal = (item.rank !== undefined && item.rank !== null && parseInt(item.rank, 10) > 0) ? parseInt(item.rank, 10) : null;
			const curProg = parseInt(item.current_progress ?? item.invested_forge_points, 10) || 0;
			if (!ownerId || !entityId || selfFp <= 0) continue;
			nextMap[`${ownerId}_${entityId}`] = {
				ownerId, entityId, cityEntityId, buildingName: gbName,
				playerName: item.player?.name || '', level, selfFp, selfPlace: rankVal, seenProgress: curProg, ts: nowTs
			};
		}

		knownSelfContribs = nextMap;
		saveKnownSelfContribs();
	}

	function getSavedMyGoldMult() {
		try {
			const savedRaw = FH.Storage.getItem(STORAGE_MY_GOLD_MULT_KEY);
			if (savedRaw !== null) {
				const parsed = parseFloat(String(savedRaw).replace(',', '.'));
				if (!Number.isNaN(parsed) && parsed > 1) return parsed;
			}
		} catch (_) {}
		return DEFAULT_MY_GOLD_MULT;
	}

	function getMyBoostPct(tier) {
		if (tier === 'gold') {
			let liveGold = NaN;
			try {
				if (typeof Parts !== 'undefined' && typeof Parts.GetContributionBoost === 'function') {
					liveGold = parseFloat(Parts.GetContributionBoost('gold'));
				}
				if ((Number.isNaN(liveGold) || liveGold <= 0) && typeof Boosts !== 'undefined' && Boosts.Sums) {
					liveGold = parseFloat(Boosts.Sums.contribution_boost_gold);
				}
			} catch (_) {}
			if (!Number.isNaN(liveGold) && liveGold > 0) {
				const mult = Math.round((1 + (liveGold / 100)) * 10000) / 10000;
				try { FH.Storage.setItem(STORAGE_MY_GOLD_MULT_KEY, String(mult)); } catch (_) {}
				return liveGold;
			}
			return Math.max(0, Math.round((getSavedMyGoldMult() - 1) * 10000) / 100);
		}
		try {
			if (typeof Parts !== 'undefined' && typeof Parts.GetContributionBoost === 'function') {
				const v = parseFloat(Parts.GetContributionBoost('copper'));
				if (!Number.isNaN(v) && v >= 0) return v;
			}
			if (typeof Boosts !== 'undefined' && Boosts.Sums) {
				const v = parseFloat(Boosts.Sums.contribution_boost);
				if (!Number.isNaN(v) && v >= 0) return v;
			}
		} catch (_) {}
		return parseFloat(FH.Main?.ArkBonus) || 0;
	}

	function canBuildingHaveGoldTier(cityEntityId) {
		if (!cityEntityId) return true;
		const levelsDict = (typeof GreatBuildings !== 'undefined') ? GreatBuildings.Levels : null;
		if (levelsDict && typeof levelsDict === 'object') {
			const costs = levelsDict[cityEntityId]?.FPCosts;
			return Array.isArray(costs) && costs.length > 200;
		}
		return true;
	}

	function isViewingOtherGbLevel(gb, entity) {
		if (!gb || gb.isPreviousLevel) return true;
		if (typeof Parts !== 'undefined' && Parts) {
			if (Parts.IsPreviousLevel) return true;
			if (Parts.IsNextLevel) {
				const inPartsDom = typeof $ === 'function' && $('#OwnPartBoxBody #gbCosts').length > 0;
				const entLv = parseInt(entity?.level, 10);
				const partsLv = parseInt(Parts.Level, 10);
				if (inPartsDom && !Number.isNaN(entLv) && !Number.isNaN(partsLv) && partsLv !== entLv) {
					return true;
				}
			}
		}
		return false;
	}

	function getLiveEntityMaxLevel(entity, isOwnGb) {
		const directMax = parseInt(entity?.max_level, 10) || 0;
		if (isOwnGb && entity?.id !== undefined) {
			const mapMax = parseInt(FH.Main?.CityMapData?.[entity.id]?.max_level, 10) || 0;
			if (mapMax > directMax) return mapMax;
		}
		return directMax;
	}

	function isGoldTierForLevel(cityEntityId, level, tierRaw, isCurrentOpenGb, rankings) {
		const lv = parseInt(level, 10) || 0;
		if (lv <= 100 || !canBuildingHaveGoldTier(cityEntityId)) return false;

		if (Array.isArray(rankings)) {
			let sawGoldBp = false;
			let sawCopperBp = false;
			for (const r of rankings) {
				const bps = r?.reward?.blueprintRewards;
				if (!Array.isArray(bps)) continue;
				for (const bp of bps) {
					const bt = String(bp?.tier?.value || bp?.tier || '').toLowerCase();
					if (bt === 'gold') sawGoldBp = true;
					else if (bt === 'copper') sawCopperBp = true;
				}
			}
			if (sawGoldBp) return true;
			if (sawCopperBp) return false;
		}

		if (isCurrentOpenGb) {
			const $tierWrap = $('#OwnPartBoxBody #gbCosts, #OwnPartBoxBody #gbCalc');
			if ($tierWrap.length > 0) {
				if ($tierWrap.hasClass('gbTier-gold')) return true;
				if ($tierWrap.hasClass('gbTier-copper')) return false;
			}
			try {
				if (typeof Parts !== 'undefined' && typeof Parts.GetShownTier === 'function') {
					return Parts.GetShownTier(0) === 'gold';
				}
			} catch (_) {}
			const curTier = String(FH.Main?.CurrentGB?.Tier || '').trim().toLowerCase();
			if (curTier === 'gold') return true;
			if (curTier === 'copper') return false;
		}

		const tStr = String(tierRaw || '').trim().toLowerCase();
		if (tStr.includes('copper')) return false;
		if (tStr.includes('gold')) return true;
		if (typeof GreatBuildings !== 'undefined' && typeof GreatBuildings.IsGoldTier === 'function' && cityEntityId) {
			return Boolean(GreatBuildings.IsGoldTier(cityEntityId, lv));
		}
		return Boolean(cityEntityId);
	}

	function getSlotsCountForGb(cityEntityId, level, isGold, isCurrentOpenGb, rankings) {
		if (isGold) return 7;
		if (Array.isArray(rankings)) {
			let sawAnyReward = false;
			for (const entry of rankings) {
				const rk = parseInt(entry?.rank, 10);
				if (rk >= 1 && entry?.reward) {
					sawAnyReward = true;
					if (rk >= 6 && rk <= 7) {
						const sp = parseInt(entry.reward.strategy_point_amount, 10) || 0;
						const meds = parseInt(entry.reward.resources?.medals, 10) || 0;
						if (sp > 0 || meds > 0 || (Array.isArray(entry.reward.blueprintRewards) && entry.reward.blueprintRewards.length > 0)) {
							return 7;
						}
					}
				}
			}
			if (sawAnyReward && rankings.some(e => parseInt(e?.rank, 10) === 5 && e?.reward) && !rankings.some(e => parseInt(e?.rank, 10) >= 6 && e?.reward)) {
				return 5;
			}
		}
		if (isCurrentOpenGb && typeof Parts !== 'undefined' && (Parts.MaezenSlots === 5 || Parts.MaezenSlots === 7)) {
			return Parts.MaezenSlots;
		}
		const lv = parseInt(level, 10) || 0;
		if (lv >= 100 && cityEntityId && canBuildingHaveGoldTier(cityEntityId)) {
			return 7;
		}
		return 5;
	}

	function getBaseRewardsForLevel(cityEntityId, level, totalFP, isGold, slotsOverride) {
		const lv = parseInt(level, 10) || 0;
		const slots = slotsOverride || (isGold ? 7 : 5);
		const use7Weights = (slots === 7 || isGold);

		if (typeof GreatBuildings !== 'undefined' && GreatBuildings.Levels?.[cityEntityId]?.FPCosts?.[lv] !== undefined) {
			const tableCost = GreatBuildings.Levels[cityEntityId].FPCosts[lv];
			const tableUses7 = Boolean(GreatBuildings.IsGoldTier?.(cityEntityId, lv));
			if (tableUses7 === use7Weights && (!totalFP || totalFP === tableCost)) {
				try { return GreatBuildings.GetLevelRewards(cityEntityId, lv); } catch (_) {}
			}
		}

		const effTotal = (totalFP && totalFP > 0)
			? totalFP
			: ((typeof GreatBuildings !== 'undefined' && GreatBuildings.Levels?.[cityEntityId]?.FPCosts?.[lv]) || 0);
		if (!effTotal || effTotal <= 0) return [];

		const targetLv = lv + 1;
		const share = targetLv < 10 ? 25 : targetLv < 40 ? 30 : targetLv < 70 ? 40 : targetLv <= 100 ? 25
			: targetLv <= 200 ? 15 : targetLv <= 300 ? 10 : targetLv <= 400 ? 7 : 5;
		const weights = use7Weights ? [5040, 2520, 840, 210, 42, 7, 1] : [120, 60, 20, 5, 1];
		const sum = weights.reduce((s, w) => s + w, 0);
		return weights.map(w => { const r = Math.round(effTotal * share / 100 * (w / sum)); return (r === 1 || r === 3) ? r + 1 : r; });
	}


	function saveSnapshotFromSnipeResult(ownerId, entityId, cityEntityId, curLevel, investedSum, totalFP, snipeData) {
		if (!ownerId || !entityId || !snipeData || snipeData.lockedLevel) return;
		ensureInspectedLoaded();

		const lockableProfitRows = snipeData.rows
			.filter(r => r.state === 'LOCKABLE' && r.netProfit > 0)
			.map(r => ({ place: r.place, topUp: r.topUp, safeTotal: r.safeTotal, netProfit: r.netProfit }));

		let heldProfit = 0;
		let lockedProfit = 0;
		if (snipeData.selfContribution > 0 && snipeData.selfCurrentPlace !== null) {
			const myRow = snipeData.rows.find(r => r.place === snipeData.selfCurrentPlace);
			const gross = myRow ? myRow.grossReward : 0;
			heldProfit = gross - snipeData.selfContribution;
			if (snipeData.alreadyLockedPlace !== null) {
				const lockRow = snipeData.rows.find(r => r.place === snipeData.alreadyLockedPlace);
				lockedProfit = (lockRow ? lockRow.grossReward : 0) - snipeData.selfContribution;
			}
		}

		const key = `${ownerId}_${entityId}`;
		inspectedGbs[key] = {
			cityEntityId: cityEntityId || '',
			level: curLevel,
			isGold: snipeData.tier === 'gold',
			slotsCount: snipeData.slotsCount || (snipeData.tier === 'gold' ? 7 : 5),
			invested: investedSum,
			total: totalFP,
			selfFp: snipeData.selfContribution,
			selfPlace: snipeData.selfCurrentPlace,
			lockedPlace: snipeData.alreadyLockedPlace,
			exactLocked: Boolean(snipeData.alreadyLockedPlace !== null && snipeData.alreadyLockedPlace === snipeData.selfCurrentPlace),
			heldProfit,
			lockedProfit,
			compFps: Array.isArray(snipeData.competitorFps) ? snipeData.competitorFps.slice(0, 7) : [],
			snipes: lockableProfitRows.map(r => Object.assign({}, r, { levelsGb: Boolean(snipeData.rows.find(x => x.place === r.place)?.levelsGb) })),
			ts: Date.now()
		};
		saveInspectedGbs();

		if (snipeData.selfContribution > 0) {
			knownSelfContribs[key] = {
				ownerId,
				entityId: parseInt(entityId, 10) || 0,
				cityEntityId: cityEntityId || '',
				buildingName: resolveBuildingName(cityEntityId, ''),
				playerName: snipeData.rel?.playerName || '',
				level: curLevel,
				selfFp: snipeData.selfContribution,
				selfPlace: snipeData.selfCurrentPlace,
				seenProgress: investedSum,
				ts: Date.now()
			};
			saveKnownSelfContribs();
		} else if (knownSelfContribs[key] && knownSelfContribs[key].level <= curLevel) {
			delete knownSelfContribs[key];
			saveKnownSelfContribs();
		}
	}

	function computeSnipeDataForGb(entity, rankings, tierHint, shouldSaveSnapshot, isCurrentOpenGb) {
		if (!entity || !Array.isArray(rankings)) return null;

		const ownerId = parseInt(entity.player_id, 10);
		const rel = evaluateOwnerRelation(ownerId, Boolean(isCurrentOpenGb));
		if (!rel.allowed || rel.isFavorite) return null;

		const curLevel = parseInt(entity.level, 10) || 0;
		const maxLevel = parseInt(entity.max_level, 10) || 0;
		const effTierHint = tierHint || entity.tier || '';
		const isGold = isGoldTierForLevel(entity.cityentity_id, curLevel, effTierHint, Boolean(isCurrentOpenGb), rankings);
		const tier = isGold ? 'gold' : 'copper';
		const slotsCount = getSlotsCountForGb(entity.cityentity_id, curLevel, isGold, Boolean(isCurrentOpenGb), rankings);
		const myBoostPct = getMyBoostPct(tier);
		const { minFp, minPct } = getMinProfitSettings();

		if (maxLevel > 0 && curLevel >= maxLevel) {
			return { lockedLevel: true, ownerId, entityId: entity.id, rel, tier, slotsCount, myBoostPct, minFp, minPct };
		}

		const totalFP = parseInt(entity.state?.forge_points_for_level_up, 10) || 0;
		if (totalFP <= 0) return null;

		const myArcMult = 1 + (myBoostPct / 100);
		const roundFn = (FH.Main && typeof FH.Main.round === 'function') ? FH.Main.round : Math.round;

		let investedSum = 0;
		let selfContribution = 0;
		let selfOrderPos = Infinity;
		const competitors = [];
		const baseRewardsByPlace = {};

		for (let idx = 0; idx < rankings.length; idx++) {
			const entry = rankings[idx];
			if (!entry) continue;
			if (entry.player) recordPlayerObj(entry.player, null, 'ranking');

			const fp = parseInt(entry.forge_points, 10) || 0;
			investedSum += fp;

			const rankNum = (entry.rank !== undefined && entry.rank !== null) ? parseInt(entry.rank, 10) : null;
			if (rankNum !== null && rankNum >= 1 && rankNum <= slotsCount && entry.reward) {
				const spAmt = parseInt(entry.reward.strategy_point_amount, 10);
				baseRewardsByPlace[rankNum] = Number.isNaN(spAmt) ? 0 : roundFn(spAmt);
			}

			const pid = entry.player?.player_id !== undefined ? parseInt(entry.player.player_id, 10) : null;
			const isSelfEntry = Boolean(entry.player?.is_self || (pid !== null && pid === FH.Player?.ID));
			const isOwnerEntry = (pid !== null && pid === ownerId);
			const isDeletedEntry = (rankNum === null || rankNum < 0) && !isOwnerEntry && !isSelfEntry;
			if (isOwnerEntry || isDeletedEntry) continue;

			if (isSelfEntry) {
				selfContribution += fp;
				if (fp > 0 && idx < selfOrderPos) selfOrderPos = idx;
				continue;
			}
			if (fp > 0) competitors.push({ fp, orderPos: idx, playerId: pid });
		}

		const recheckRel = evaluateOwnerRelation(ownerId, Boolean(isCurrentOpenGb));
		if (!recheckRel.allowed || recheckRel.isFavorite) return null;

		const fallbackRewards = getBaseRewardsForLevel(entity.cityentity_id, curLevel, totalFP, isGold, slotsCount);
		for (let p = 1; p <= slotsCount; p++) {
			if (baseRewardsByPlace[p] === undefined) baseRewardsByPlace[p] = fallbackRewards[p - 1] || 0;
		}

		competitors.sort((a, b) => (b.fp - a.fp) || (a.orderPos - b.orderPos));
		const competitorFps = competitors.map(c => c.fp);

		const actualRemaining = Math.max(0, totalFP - investedSum);
		const remainingWithoutSelf = actualRemaining + selfContribution;

		function needToBeatUs(comp, X) {
			const cFp = comp ? comp.fp : 0;
			if (cFp > X) return 0;
			if (cFp === X) {
				if (X <= 0) return 0;
				if (X === selfContribution && selfContribution > 0) {
					return (selfOrderPos < (comp ? comp.orderPos : Infinity)) ? 1 : 0;
				}
				return 0;
			}
			return (X + 1) - cFp;
		}

		function sumCompetitorsNeed(k, X) {
			let sum = 0;
			for (let j = 0; j < k; j++) {
				const n = needToBeatUs(competitors[j], X);
				if (j === k - 1 && n === 0) return 0;
				sum += n;
			}
			return sum;
		}

		function isPlaceLockedAt(k, X) {
			if (X < 1 || X > remainingWithoutSelf) return false;
			const sumNeed = sumCompetitorsNeed(k, X);
			return sumNeed > 0 && (remainingWithoutSelf - X) < sumNeed;
		}

		let alreadyLockedPlace = null;
		let selfCurrentPlace = null;
		if (selfContribution > 0) {
			let aheadNow = 0;
			for (const c of competitors) {
				if (needToBeatUs(c, selfContribution) === 0) aheadNow++;
			}
			selfCurrentPlace = aheadNow + 1;
			for (let k = 1; k <= slotsCount; k++) {
				if (isPlaceLockedAt(k, selfContribution)) { alreadyLockedPlace = k; break; }
			}
		}

		const rows = [];
		let prevSafeTotal = null;
		let bestWaitHint = null;

		for (let k = 1; k <= slotsCount; k++) {
			const baseFp = baseRewardsByPlace[k] || 0;
			const grossReward = baseFp > 0 ? roundFn(baseFp * myArcMult) : 0;

			if (alreadyLockedPlace !== null && k === alreadyLockedPlace) {
				rows.push({
					place: k, state: 'HELD_LOCKED', baseFp, grossReward, safeTotal: selfContribution,
					topUp: 0, netProfit: grossReward - selfContribution, meetsLimit: true,
					isSelfSpot: selfCurrentPlace === k, exactSpotLocked: selfCurrentPlace === k
				});
				prevSafeTotal = selfContribution;
				continue;
			}
			if (alreadyLockedPlace !== null && k > alreadyLockedPlace) {
				rows.push({ place: k, state: 'BETTER_LOCKED', baseFp, grossReward, alreadyLockedPlace });
				continue;
			}
			if (actualRemaining <= 0 || !isPlaceLockedAt(k, remainingWithoutSelf)) {
				rows.push({ place: k, state: 'IMPOSSIBLE', baseFp, grossReward });
				continue;
			}

			let lo = Math.max(1, selfContribution);
			let hi = remainingWithoutSelf;
			while (lo < hi) {
				const mid = Math.floor((lo + hi) / 2);
				if (isPlaceLockedAt(k, mid)) hi = mid;
				else lo = mid + 1;
			}

			const safeTotal = lo;
			if (prevSafeTotal !== null && safeTotal === prevSafeTotal) {
				rows.push({ place: k, state: 'SAME_AS_HIGHER', baseFp, grossReward });
				continue;
			}
			prevSafeTotal = safeTotal;

			const topUp = Math.max(0, safeTotal - selfContribution);
			const netProfit = grossReward - safeTotal;
			const meetsLimit = meetsOverviewThreshold(safeTotal, netProfit, minFp, minPct);
			const levelsGb = (safeTotal === remainingWithoutSelf);
			const isSelfSpot = (selfCurrentPlace === k);

			if (!meetsLimit && grossReward >= 2) {
				const targetX = computeMaxTargetForLimit(grossReward, minFp, minPct);
				if (targetX >= Math.max(1, selfContribution)) {
					const sNeed = sumCompetitorsNeed(k, targetX);
					if (sNeed > 0) {
						const maxAllowedRem = targetX + sNeed - 1;
						const missingFp = remainingWithoutSelf - maxAllowedRem;
						if (missingFp > 0 && (!bestWaitHint || missingFp < bestWaitHint.missingFp)) {
							bestWaitHint = { place: k, missingFp };
						}
					}
				}
			}

			rows.push({
				place: k, state: 'LOCKABLE', baseFp, grossReward, safeTotal, topUp,
				netProfit, meetsLimit, levelsGb, isSelfSpot
			});
		}

		const resultObj = {
			lockedLevel: false, ownerId, entityId: entity.id, rel: recheckRel, tier, slotsCount, myBoostPct,
			minFp, minPct, actualRemaining, selfContribution, selfCurrentPlace, alreadyLockedPlace,
			competitorFps, bestWaitHint, rows
		};

		if (shouldSaveSnapshot) {
			saveSnapshotFromSnipeResult(ownerId, entity.id, entity.cityentity_id, curLevel, investedSum, totalFP, resultObj);
			if (lastOverviewState && lastOverviewState.playerId === ownerId) {
				for (const item of lastOverviewState.rawRows) {
					if (item.entityId === parseInt(entity.id, 10)) {
						item.currentProgress = investedSum;
						item.maxProgress = totalFP;
						item.level = curLevel;
						item.playerRank = selfCurrentPlace;
						item.tierRaw = tier;
					}
				}
				lastOverviewState.evalData = evaluateOverviewRows(ownerId, lastOverviewState.rawRows);
				if ($('#pmSnipeOverviewBox').length > 0) renderOverviewBoxContent(false);
			}
		}

		return resultObj;
	}

	function computeSnipeData(shouldSaveSnapshot) {
		const gb = FH.Main?.CurrentGB;
		if (!gb || isViewingOtherGbLevel(gb, gb.Entity)) return null;
		return computeSnipeDataForGb(gb.Entity, gb.Rankings, gb.Tier || gb.Entity?.tier, shouldSaveSnapshot, true);
	}

	function tryDirectGbSnapshotFromNetwork(ownerId, entityId, reqArgs, respData, rankings) {
		ensureInspectedLoaded();
		const rel = evaluateOwnerRelation(ownerId);
		if (!rel.allowed || rel.isFavorite) return;

		let ent = (respData && typeof respData === 'object' && !Array.isArray(respData) && respData.entity) ? respData.entity : null;
		let tierHint = respData?.tier || ent?.tier || '';
		let isCurMatch = false;

		const curGb = FH.Main?.CurrentGB;
		if (curGb?.Entity && parseInt(curGb.Entity.id, 10) === entityId && parseInt(curGb.Entity.player_id, 10) === ownerId) {
			if (!isViewingOtherGbLevel(curGb, curGb.Entity)) {
				if (!ent) ent = curGb.Entity;
				tierHint = tierHint || curGb.Tier || curGb.Entity?.tier || '';
				isCurMatch = true;
			}
		}

		if (!ent) {
			const ovRow = (lastOverviewState && lastOverviewState.playerId === ownerId)
				? lastOverviewState.rawRows.find(x => x.entityId === entityId)
				: null;
			const snap = inspectedGbs[`${ownerId}_${entityId}`] || null;
			const reqLevel = reqArgs && reqArgs.length >= 3 ? parseInt(reqArgs[2], 10) : NaN;
			const cityEntityId = ovRow?.cityEntityId || snap?.cityEntityId || '';
			const level = !Number.isNaN(reqLevel) ? reqLevel : (ovRow ? ovRow.level : (snap ? snap.level : -1));
			let totalFp = 0;
			if (ovRow && ovRow.level === level && ovRow.maxProgress > 0) totalFp = ovRow.maxProgress;
			else if (snap && snap.level === level && snap.total > 0) totalFp = snap.total;
			else if (cityEntityId && level >= 0 && typeof GreatBuildings !== 'undefined') {
				totalFp = parseInt(GreatBuildings.Levels?.[cityEntityId]?.FPCosts?.[level], 10) || 0;
			}
			if (cityEntityId && level >= 0 && totalFp > 0) {
				tierHint = tierHint || ovRow?.tierRaw || (snap?.isGold ? 'gold' : '');
				ent = {
					id: entityId, player_id: ownerId, cityentity_id: cityEntityId,
					level, max_level: ovRow?.maxLevel || 0, state: { forge_points_for_level_up: totalFp }
				};
			}
		}

		if (ent) computeSnipeDataForGb(ent, rankings, tierHint, true, isCurMatch);
	}

	function formatSignedFp(val) {
		const formatted = FH.HTML.Format(val);
		return val > 0 ? ('+' + formatted) : formatted;
	}

	function buildSnipeBoxHtml(snipe) {
		ensureInspectedLoaded();
		const showAll = FH.Storage.getItem(STORAGE_SHOW_ALL_KEY) === 'true';
		const boostFormatted = String(Math.round(snipe.myBoostPct * 10) / 10).replace('.', ',');
		const multLim = String(Math.round((1 + (snipe.minPct || 0) / 100) * 1000) / 1000).replace('.', ',');
		const tierIcon = snipe.tier === 'gold' ? '\uD83D\uDFE1 Zlato' : '\uD83D\uDFE4 M\u011b\u010f';

		let otherTipsHtml = '';
		if (lastOverviewState && lastOverviewState.playerId === snipe.ownerId && lastOverviewState.evalData) {
			const otherCands = lastOverviewState.evalData.candidates.filter(c => c.entityId !== parseInt(snipe.entityId, 10));
			if (otherCands.length > 0) {
				const shortList = otherCands.slice(0, 3)
					.map(c => `${FH.HTML.escapeHtml(c.buildingName)} (${c.placesLabel}${c.minLock ? ' od ' + FH.HTML.Format(c.minLock) : ''})`)
					.join(' \u00b7 ');
				otherTipsHtml = `<div class="pm-other-tips-bar" title="Kliknut\u00edm otev\u0159e\u0161 okno Kontrola VB se v\u0161emi tipy u tohoto hr\u00e1\u010de">` +
					`\uD83C\uDFAF Dal\u0161\u00ed tipy u hr\u00e1\u010de (${otherCands.length}): ${shortList} \u2014 <u>Zobrazit p\u0159ehled</u></div>`;
			}
		}

		if (snipe.lockedLevel) {
			return `<div id="pm-snipe-box">${otherTipsHtml}<div class="pm-snipe-head">` +
				`<span><span class="pm-snipe-title">\uD83C\uDFAF Podhozy</span> <span class="pm-rel-badge">${snipe.rel.relationLabel}</span></span>` +
				`<span style="font-size:13px;font-weight:700;">\uD83D\uDD12 \u00darove\u0148 zat\u00edm nen\u00ed odem\u010den\u00e1</span></div></div>`;
		}

		const visibleRows = showAll
			? snipe.rows
			: snipe.rows.filter(r => r.state === 'HELD_LOCKED' || (r.state === 'LOCKABLE' && (r.meetsLimit || r.isSelfSpot)));

		const toggleLabel = showAll ? `Nad limit (\u2265${snipe.minFp})` : `V\u0161e (${snipe.rows.length})`;
		const out = [];

		out.push(`<div id="pm-snipe-box">${otherTipsHtml}<div class="pm-snipe-head"><span>` +
			`<span class="pm-snipe-title">\uD83C\uDFAF Podhozy</span>` +
			`<span class="pm-rel-badge">${snipe.rel.relationLabel}</span>` +
			`<span class="pm-snipe-bonus">(${tierIcon} <b>${boostFormatted}%</b> \u00b7 \u2265${FH.HTML.Format(snipe.minFp)} BV / ${multLim}&times;)</span>` +
			`</span><button type="button" class="btn btn-slim pm-snipe-toggle-all">${toggleLabel}</button></div>`);

		if (visibleRows.length === 0) {
			const anyLockable = snipe.rows.some(r => r.state === 'LOCKABLE');
			const maxSmallProfit = snipe.rows
				.filter(r => r.state === 'LOCKABLE' && r.netProfit > 0)
				.reduce((mx, r) => Math.max(mx, r.netProfit), 0);
			let msg = 'V\u0161echny pozice jsou u\u017e obsazen\u00e9 nebo zamknut\u00e9.';
			if (anyLockable) {
				msg = maxSmallProfit > 0
					? `\u017d\u00e1dn\u00fd podhoz nad limit \u2265 ${FH.HTML.Format(snipe.minFp)} BV / ${multLim}\u00d7 (max. +${FH.HTML.Format(maxSmallProfit)} BV)`
					: '\u017d\u00e1dn\u00fd ziskov\u00fd podhoz';
				if (snipe.bestWaitHint) {
					msg += ` \u00b7 do limitu <b>P${snipe.bestWaitHint.place}</b> chyb\u00ed <b>+${FH.HTML.Format(snipe.bestWaitHint.missingFp)} BV</b>`;
				}
			}
			out.push(`<div class="pm-snipe-empty">${msg}</div></div>`);
			return out.join('');
		}

		out.push(`<table class="foe-table pm-snipe-table"><thead><tr>` +
			`<th>#</th><th class="text-center">Z\u00e1mek (100%)</th><th class="text-center">N\u00e1vrat</th><th class="text-center">\u010cist\u00fd zisk</th>` +
			`</tr></thead><tbody>`);

		for (const row of visibleRows) {
			if (row.state === 'HELD_LOCKED') {
				const profCls = row.netProfit >= 0 ? 'pm-profit-pos' : 'pm-profit-neg';
				const heldLbl = row.exactSpotLocked === false
					? `\u2705 Ji\u0161t\u011bno min. P${row.place} (${FH.HTML.Format(row.safeTotal)})`
					: `\u2705 Dr\u017e\u00ed\u0161 (${FH.HTML.Format(row.safeTotal)})`;
				out.push(`<tr class="bg-blue"><td class="pm-place-cell">P${row.place}</td>` +
					`<td class="text-center"><b>${heldLbl}</b></td>` +
					`<td class="text-center">${FH.HTML.Format(row.grossReward)}</td>` +
					`<td class="text-center"><span class="pm-profit-val ${profCls}">${formatSignedFp(row.netProfit)}</span></td></tr>`);
				continue;
			}
			if (row.state === 'BETTER_LOCKED') {
				out.push(`<tr class="text-grey"><td class="pm-place-cell">P${row.place}</td>` +
					`<td class="text-center"><small>dr\u017e\u00ed\u0161 P${row.alreadyLockedPlace}</small></td>` +
					`<td class="text-center">${FH.HTML.Format(row.grossReward)}</td><td class="text-center">-</td></tr>`);
				continue;
			}
			if (row.state === 'IMPOSSIBLE' || row.state === 'SAME_AS_HIGHER') {
				out.push(`<tr class="text-grey"><td class="pm-place-cell">P${row.place}</td>` +
					`<td class="text-center">-</td><td class="text-center">${FH.HTML.Format(row.grossReward)}</td><td class="text-center">-</td></tr>`);
				continue;
			}

			const profCls = row.meetsLimit ? 'pm-profit-pos' : (row.netProfit > 0 ? 'pm-profit-low' : (row.netProfit < 0 ? 'pm-profit-neg' : ''));
			const rowBg = row.isSelfSpot ? 'bg-blue' : (row.meetsLimit ? 'bg-green' : '');
			const warnIcon = row.levelsGb ? ' \u26A0\uFE0F' : '';
			const warnTitle = row.levelsGb ? 'Pozor: tento vklad rovnou dokon\u010d\u00ed \u00farove\u0148 budovy! ' : '';
			const lowNote = (!row.meetsLimit && row.netProfit > 0) ? ' <small style="opacity:0.85;">(pod limitem)</small>' : '';
			const depositLabel = snipe.selfContribution > 0
				? `+${FH.HTML.Format(row.topUp)} <small style="font-size:12.5px;font-weight:600;">(=${FH.HTML.Format(row.safeTotal)})</small>${warnIcon}`
				: `${FH.HTML.Format(row.topUp)}${warnIcon}`;

			out.push(`<tr class="${rowBg}"><td class="pm-place-cell">${row.isSelfSpot ? '\uD83D\uDCCD ' : ''}P${row.place}</td>` +
				`<td class="text-center"><strong class="pm-snipe-copy copy-fp clickable" data-copy="${row.topUp}" title="${warnTitle}Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 p\u0159esn\u00fd doplatek (${FH.HTML.Format(row.topUp)} BV)">${depositLabel}</strong></td>` +
				`<td class="text-center" style="font-weight:600;">${FH.HTML.Format(row.grossReward)}</td>` +
				`<td class="text-center"><span class="pm-profit-val ${profCls}">${formatSignedFp(row.netProfit)}</span>${lowNote}</td></tr>`);
		}

		out.push(`</tbody></table></div>`);
		return out.join('');
	}


	function solveBestCaseLockTotal(k, remainingWithoutSelf, selfFp, compFps) {
		if (remainingWithoutSelf <= 0) return null;

		function needToBeat(idx, X) {
			const cFp = idx < compFps.length ? compFps[idx] : 0;
			return cFp >= X ? 0 : ((X + 1) - cFp);
		}

		function sumNeed(X) {
			let s = 0;
			for (let j = 0; j < k; j++) {
				const n = needToBeat(j, X);
				if (j === k - 1 && n === 0) return 0;
				s += n;
			}
			return s;
		}

		function isLocked(X) {
			if (X < 1 || X > remainingWithoutSelf) return false;
			const sn = sumNeed(X);
			return sn > 0 && (remainingWithoutSelf - X) < sn;
		}

		if (!isLocked(remainingWithoutSelf)) return null;

		let lo = Math.max(1, selfFp);
		let hi = remainingWithoutSelf;
		while (lo < hi) {
			const mid = Math.floor((lo + hi) / 2);
			if (isLocked(mid)) hi = mid;
			else lo = mid + 1;
		}
		return lo;
	}

	function evaluateOverviewRows(playerId, rawRows) {
		ensureInspectedLoaded();
		const { minFp, minPct } = getMinProfitSettings();
		const copperBoostPct = getMyBoostPct('copper');
		const goldBoostPct = getMyBoostPct('gold');
		const copperMult = 1 + (copperBoostPct / 100);
		const goldMult = 1 + (goldBoostPct / 100);
		const roundFn = (FH.Main && typeof FH.Main.round === 'function') ? FH.Main.round : Math.round;

		const candidates = [];
		const heldRows = [];
		const unchangedIdleRows = [];
		const otherOpenRows = [];
		const alertKeys = [];
		let openCount = 0;
		let changedCount = 0;

		for (const r of rawRows) {
			if (!r || !r.isOpen || r.maxProgress <= 0 || r.currentProgress >= r.maxProgress) continue;
			openCount++;

			const level = r.level;
			const targetLevel = level + 1;
			const curProg = r.currentProgress;
			const maxProg = r.maxProgress;
			const remainingFp = maxProg - curProg;

			const snapKey = `${playerId}_${r.entityId}`;
			const snap = inspectedGbs[snapKey] || null;
			const thContrib = knownSelfContribs[snapKey] || null;
			const isSameLevel = Boolean(snap && snap.level === level);
			const isSameThLevel = Boolean(thContrib && thContrib.level === level);

			const isGold = isGoldTierForLevel(r.cityEntityId, level, r.tierRaw || (isSameLevel && snap?.isGold ? 'gold' : ''), false, null);
			const slotsCount = (isSameLevel && snap?.slotsCount) ? snap.slotsCount : (isGold ? 7 : ((level === 100 && canBuildingHaveGoldTier(r.cityEntityId)) ? 7 : 5));
			const myMult = isGold ? goldMult : copperMult;
			const baseRewards = getBaseRewardsForLevel(r.cityEntityId, level, maxProg, isGold, slotsCount);
			const grossRewards = baseRewards.map(b => b > 0 ? roundFn(b * myMult) : 0);

			const knownSelfFp = isSameLevel ? (snap.selfFp || 0) : (isSameThLevel ? (thContrib.selfFp || 0) : 0);
			const prevSelfPlace = isSameLevel ? snap.selfPlace : (isSameThLevel ? thContrib.selfPlace : null);
			const liveSelfPlace = (r.playerRank !== undefined && r.playerRank !== null && r.playerRank > 0)
				? r.playerRank
				: prevSelfPlace;
			const rankDropped = Boolean(
				prevSelfPlace !== null && r.playerRank !== undefined && r.playerRank !== null && r.playerRank > prevSelfPlace
			);
			const hasSelfInGb = Boolean(knownSelfFp > 0 || (r.playerRank !== undefined && r.playerRank !== null && r.playerRank > 0));

			const isExactUnchanged = Boolean(isSameLevel && snap.invested === curProg && !rankDropped);
			const hasChangedSinceSnap = Boolean(
				(snap && (!isSameLevel || snap.invested !== curProg || rankDropped)) ||
				(!isSameLevel && isSameThLevel && thContrib.seenProgress !== curProg)
			);
			const deltaFp = isSameLevel && snap
				? (curProg - snap.invested)
				: (isSameThLevel && thContrib ? (curProg - thContrib.seenProgress) : curProg);

			if (hasChangedSinceSnap) changedCount++;

			if (isExactUnchanged) {
				if (snap.selfFp > 0 && snap.selfPlace !== null) {
					const curHeldPl = liveSelfPlace || snap.selfPlace;
					const exactLck = snap.lockedPlace !== null && snap.lockedPlace === curHeldPl;
					heldRows.push({
						entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
						currentProgress: curProg, maxProgress: maxProg, remainingFp,
						heldPlace: curHeldPl, isLocked: exactLck, minLockedPlace: snap.lockedPlace,
						selfFp: snap.selfFp, heldProfit: snap.heldProfit || 0, needsRecheck: false, deltaFp: 0, rankDropped: false
					});
				}

				const qualifyingSnapSnipes = Array.isArray(snap.snipes)
					? snap.snipes.filter(s =>
						(snap.lockedPlace === null || s.place < snap.lockedPlace) &&
						meetsOverviewThreshold(s.safeTotal || s.topUp, s.netProfit, minFp, minPct)
					)
					: [];

				if (qualifyingSnapSnipes.length > 0) {
					const best = qualifyingSnapSnipes.reduce((a, b) => (b.netProfit > a.netProfit ? b : a), qualifyingSnapSnipes[0]);
					const placesLabel = qualifyingSnapSnipes.length > 1
						? `P${qualifyingSnapSnipes[0].place}\u2013P${qualifyingSnapSnipes[qualifyingSnapSnipes.length - 1].place}`
						: `P${qualifyingSnapSnipes[0].place}`;
					candidates.push({
						entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
						currentProgress: curProg, maxProgress: maxProg, remainingFp,
						checkState: 'VERIFIED_OPEN', placesLabel, minLock: best.topUp, bestProfit: best.netProfit,
						spotLines: qualifyingSnapSnipes.map(s => `P${s.place}: z\u00e1mek ${FH.HTML.Format(s.topUp)} BV (\u010dist\u00fd +${FH.HTML.Format(s.netProfit)} BV)${s.levelsGb || s.topUp >= remainingFp ? ' \u26A0\uFE0F zav\u0159e VB' : ''}`)
					});
					alertKeys.push(`V_${r.entityId}_${level}_${best.topUp}`);
				} else if (!(snap.selfFp > 0 && snap.selfPlace !== null)) {
					unchangedIdleRows.push({
						entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
						currentProgress: curProg, maxProgress: maxProg, remainingFp
					});
				}
				continue;
			}

			const lockedPlaceNow = (isSameLevel && snap) ? snap.lockedPlace : null;
			const curHeldNow = liveSelfPlace || (isSameLevel && snap ? snap.selfPlace : null);
			const exactLockedAfterChange = Boolean(lockedPlaceNow !== null && (curHeldNow === null || curHeldNow >= lockedPlaceNow));
			if (lockedPlaceNow !== null && exactLockedAfterChange) {
				const effPl = lockedPlaceNow;
				const effProf = (snap.lockedProfit !== undefined && effPl === snap.lockedPlace) ? snap.lockedProfit : (snap.heldProfit || 0);
				heldRows.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					heldPlace: effPl, isLocked: true, minLockedPlace: lockedPlaceNow, selfFp: snap.selfFp,
					heldProfit: effProf, needsRecheck: false, deltaFp, rankDropped: false
				});
				if (lockedPlaceNow === 1) continue;
			} else if (hasSelfInGb) {
				const estPlace = liveSelfPlace || 1;
				const estGross = grossRewards[estPlace - 1] || 0;
				const estProfit = knownSelfFp > 0 ? (estGross - knownSelfFp) : 0;
				heldRows.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					heldPlace: liveSelfPlace, isLocked: false, minLockedPlace: lockedPlaceNow, selfFp: knownSelfFp,
					heldProfit: estProfit, needsRecheck: true, deltaFp, rankDropped
				});
			}

			const knownCompFps = (isSameLevel && snap && Array.isArray(snap.compFps)) ? snap.compFps : [];
			const remWithoutSelf = remainingFp + knownSelfFp;
			const maxCheckPlace = lockedPlaceNow !== null ? (lockedPlaceNow - 1) : grossRewards.length;
			const viableSpots = [];
			let selfLockOption = null;
			let prevLockTotal = null;

			for (let idx = 0; idx < maxCheckPlace; idx++) {
				const place = idx + 1;
				const gross = grossRewards[idx] || 0;
				if (gross <= 0) continue;

				const safeTotal = solveBestCaseLockTotal(place, remWithoutSelf, knownSelfFp, knownCompFps);
				if (safeTotal === null) continue;
				if (prevLockTotal !== null && safeTotal === prevLockTotal) continue;
				prevLockTotal = safeTotal;

				const topUp = Math.max(0, safeTotal - knownSelfFp);
				const maxProfit = gross - safeTotal;
				const levelsWarn = topUp >= remainingFp ? ' \u26A0\uFE0F zav\u0159e VB' : '';

				if (hasSelfInGb && !exactLockedAfterChange && liveSelfPlace === place && maxProfit >= 0) {
					selfLockOption = { place, topUp, safeTotal, maxProfit, levelsWarn };
				}
				if (topUp > 0 && meetsOverviewThreshold(safeTotal, maxProfit, minFp, minPct)) {
					viableSpots.push({ place, minLock: topUp, safeTotal, maxProfit, levelsWarn });
				}
			}

			if (viableSpots.length > 0) {
				const placesLabel = viableSpots.length > 1
					? `P${viableSpots[0].place}\u2013P${viableSpots[viableSpots.length - 1].place}`
					: `P${viableSpots[0].place}`;
				candidates.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					checkState: hasChangedSinceSnap ? 'CHANGED' : 'NEW',
					levelChanged: Boolean(snap && !isSameLevel), deltaFp,
					isMultiPlace: viableSpots.length > 1, placesLabel,
					minLock: viableSpots[0].minLock, bestProfit: viableSpots[0].maxProfit,
					spotLines: viableSpots.slice(0, 3).map(v =>
						(knownSelfFp > 0
							? `P${v.place}: doplatek od ${FH.HTML.Format(v.minLock)} BV (a\u017e +${FH.HTML.Format(v.maxProfit)} BV)`
							: `P${v.place}: od ${FH.HTML.Format(v.minLock)} BV (a\u017e +${FH.HTML.Format(v.maxProfit)} BV)`) + v.levelsWarn
					)
				});
				alertKeys.push(`C_${r.entityId}_${level}_${curProg}`);
			} else if (hasSelfInGb && lockedPlaceNow === null) {
				const placeLbl = liveSelfPlace ? `P${liveSelfPlace}` : 'tv\u016fj n\u00e1hoz';
				const lines = [];
				if (rankDropped) lines.push(`\u26A0\uFE0F Posun po\u0159ad\u00ed z P${prevSelfPlace} na P${liveSelfPlace}!`);
				if (selfLockOption) {
					lines.push(`Lze pojistit P${selfLockOption.place}: doplatek od ${FH.HTML.Format(selfLockOption.topUp)} BV (+${FH.HTML.Format(selfLockOption.maxProfit)} BV)`);
				} else if (knownSelfFp > 0) {
					lines.push(`Tv\u016fj nepoji\u0161t\u011bn\u00fd vklad: ${FH.HTML.Format(knownSelfFp)} BV \u2014 otev\u0159i pro kontrolu`);
				} else {
					lines.push(`M\u00e1\u0161 zde aktivn\u00ed n\u00e1hoz (${placeLbl}) \u2014 otev\u0159i pro na\u010dten\u00ed a kontrolu`);
				}
				candidates.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					checkState: 'WATCH_SELF', levelChanged: false, deltaFp,
					isMultiPlace: false, placesLabel: placeLbl,
					minLock: selfLockOption ? selfLockOption.topUp : 0,
					bestProfit: selfLockOption ? selfLockOption.maxProfit : 0,
					spotLines: lines
				});
				alertKeys.push(`W_${r.entityId}_${level}_${curProg}_${liveSelfPlace || 0}`);
			} else {
				const p1Gross = grossRewards[0] || 0;
				const maxAllowedX = computeMaxTargetForLimit(p1Gross, minFp, minPct);
				const c0 = knownCompFps[0] || 0;
				const missingForP1 = (maxAllowedX >= Math.max(1, knownSelfFp) && maxAllowedX > c0)
					? Math.max(1, remWithoutSelf - (2 * maxAllowedX - c0))
					: null;
				otherOpenRows.push({
					entityId: r.entityId, buildingName: r.buildingName, isGold, level, targetLevel,
					currentProgress: curProg, maxProgress: maxProg, remainingFp,
					hasChangedSinceSnap, deltaFp, missingForP1
				});
			}
		}

		otherOpenRows.sort((a, b) => (a.missingForP1 ?? 999999999) - (b.missingForP1 ?? 999999999));

		return {
			isFavoriteAlly: false, minFp, minPct, copperBoostPct, goldBoostPct, openCount, changedCount,
			candidates, heldRows, unchangedIdleRows, otherOpenRows, alertKeys
		};
	}


	function normalizeOverviewFromGbList(rowsArr, fallbackPlayerId) {
		const firstPlayer = Array.isArray(rowsArr) && rowsArr[0]?.player ? rowsArr[0].player : null;
		if (firstPlayer) recordPlayerObj(firstPlayer, null, 'overview');
		const playerId = parseInt(firstPlayer?.player_id ?? fallbackPlayerId, 10);
		if (!playerId || Number.isNaN(playerId)) return null;

		const mapped = (Array.isArray(rowsArr) ? rowsArr : []).map(r => {
			const entityId = parseInt(r.entity_id ?? r.entityId, 10);
			const cityEntityId = r.city_entity_id || r.cityentity_id || r.cityEntityId || '';
			const level = parseInt(r.level ?? r.current_level, 10) || 0;
			const maxLevel = parseInt(r.max_level ?? r.maxLevel, 10) || 0;
			const curProg = parseInt(r.current_progress ?? r.invested_forge_points ?? r.currentProgress, 10) || 0;
			const maxProg = parseInt(r.max_progress ?? r.forge_points_for_level_up ?? r.maxProgress, 10) || 0;
			const tierRaw = (r.currentTier && typeof r.currentTier === 'object')
				? r.currentTier.value
				: (r.currentTier || r.tier?.value || r.tier || r.prestige_tier || '');
			const rawRank = r.rank !== undefined && r.rank !== null ? parseInt(r.rank, 10) : NaN;
			const playerRank = (!Number.isNaN(rawRank) && rawRank > 0) ? rawRank : null;
			const canContribute = r.canContribute !== false && r.can_contribute !== false;
			const unlockedOk = !(maxLevel > 0 && level >= maxLevel && curProg === 0);

			return {
				entityId, cityEntityId, buildingName: resolveBuildingName(cityEntityId, r.name),
				level, maxLevel, currentProgress: curProg, maxProgress: maxProg, tierRaw, playerRank,
				isOpen: Boolean(canContribute && unlockedOk && maxProg > 0 && curProg < maxProg)
			};
		});

		return { playerId, rawRows: mapped };
	}

	function normalizeOverviewFromCityVisit(respData) {
		const op = respData?.other_player;
		if (op) recordPlayerObj(op, null, 'social');
		const playerId = parseInt(op?.player_id, 10);
		if (!playerId || Number.isNaN(playerId)) return null;

		const entities = Array.isArray(respData?.city_map?.entities) ? respData.city_map.entities : [];
		const gbEntities = entities.filter(x => x && x.type === 'greatbuilding');

		const mapped = gbEntities.map(x => {
			const entityId = parseInt(x.id ?? x.entity_id, 10);
			const cityEntityId = x.cityentity_id || x.city_entity_id || '';
			const level = parseInt(x.level, 10) || 0;
			const maxLevel = parseInt(x.max_level ?? x.maxLevel, 10) || 0;
			const curProg = parseInt(x.state?.invested_forge_points ?? x.state?.current_progress, 10) || 0;
			const fallbackMax = (typeof GreatBuildings !== 'undefined' && GreatBuildings.Levels?.[cityEntityId]?.FPCosts?.[level]) || 0;
			const maxProg = parseInt(x.state?.forge_points_for_level_up ?? x.state?.max_progress, 10) || fallbackMax;
			const connected = x.connected !== undefined && x.connected !== 0 && x.connected !== false;
			const unlockedOk = !(maxLevel > 0 && level >= maxLevel && curProg === 0);
			let tierRaw = (x.currentTier && typeof x.currentTier === 'object') ? x.currentTier.value : (x.tier || '');
			if (!tierRaw && level > 100 && cityEntityId && canBuildingHaveGoldTier(cityEntityId)) {
				tierRaw = Array.isArray(x.bonuses) ? (x.bonuses.length > 0 ? 'gold' : 'copper') : 'gold';
			}

			return {
				entityId, cityEntityId, buildingName: resolveBuildingName(cityEntityId, x.name),
				level, maxLevel, currentProgress: curProg, maxProgress: maxProg, tierRaw, playerRank: null,
				isOpen: Boolean(connected && unlockedOk && maxProg > 0 && curProg < maxProg)
			};
		});

		return { playerId, rawRows: mapped };
	}

	function openOrUpdateOverviewWindow() {
		ensureInspectedLoaded();
		if (lastOverviewState && (lastOverviewState.rel?.isFavorite || isFavoritePlayer(lastOverviewState.playerId))) {
			lastOverviewState = null;
		}
		const hasValidPlayer = Boolean(lastOverviewState && lastOverviewState.rel?.allowed && !lastOverviewState.rel?.isFavorite);
		if (!hasValidPlayer) {
			closeOverviewWindowIfOpen();
			return;
		}
		injectStyles();
		if ($('#pmSnipeOverviewBox').length === 0) {
			FH.HTML.Box({
				id: 'pmSnipeOverviewBox', title: '\uD83C\uDFAF Kontrola VB \u2014 podhozy',
				auto_close: true, dragdrop: true, minimize: true, resize: true
			});
		}
		renderOverviewBoxContent(false);
	}

	function buildOverviewResultsHtml(evalData) {
		const multLabel = String(Math.round((1 + evalData.minPct / 100) * 1000) / 1000).replace('.', ',');
		const h = [];

		h.push(`<div class="pm-ov-stats"><span>Otev\u0159en\u00e9: <b>${evalData.openCount}</b> \u00b7 Tipy / ke kontrole: <b>${evalData.candidates.length}</b> \u00b7 Zm\u011bny: <b>${evalData.changedCount}</b> \u00b7 Beze zm\u011bny: <b>${evalData.unchangedIdleRows.length}</b></span></div>`);

		if (evalData.candidates.length === 0) {
			let emptyMsg;
			if (evalData.openCount === 0) emptyMsg = '\u017d\u00e1dn\u00e9 otev\u0159en\u00e9 Velkolep\u00e9 budovy k p\u0159\u00edhozu.';
			else if (evalData.unchangedIdleRows.length > 0 && evalData.changedCount === 0 && evalData.otherOpenRows.length === 0) {
				emptyMsg = '\u2705 Od posledn\u00ed kontroly \u017e\u00e1dn\u00e1 zm\u011bna \u2014 nemus\u00ed\u0161 nic otv\u00edrat.';
			} else {
				emptyMsg = `\u017d\u00e1dn\u00e1 budova te\u010f nespl\u0148uje limit zisku (\u2265 ${FH.HTML.Format(evalData.minFp)} BV a \u2265 ${multLabel}\u00d7).`;
			}
			h.push(`<div class="pm-ov-empty">${emptyMsg}</div>`);
		} else {
			for (const c of evalData.candidates) {
				const isVerified = c.checkState === 'VERIFIED_OPEN';
				const isChanged = c.checkState === 'CHANGED';
				const isWatchSelf = c.checkState === 'WATCH_SELF';
				const goldTag = c.isGold ? `<span class="pm-ov-tier-tag">Zlato</span>` : '';

				let badgeTxt;
				if (isVerified) badgeTxt = `\u2705 Ov\u011b\u0159eno \u00b7 ${c.placesLabel}`;
				else if (isWatchSelf) {
					const dTxt = c.deltaFp !== 0 ? `${c.deltaFp > 0 ? '+' : ''}${FH.HTML.Format(c.deltaFp)} BV \u00b7 ` : '';
					badgeTxt = `\uD83D\uDCCD ${dTxt}Zkontroluj ${c.placesLabel}`;
				} else if (isChanged) {
					const dTxt = c.levelChanged ? 'Nov\u00e1 \u00far.' : `${c.deltaFp >= 0 ? '+' : ''}${FH.HTML.Format(c.deltaFp)} BV`;
					badgeTxt = `\uD83D\uDD04 ${dTxt} \u00b7 Mo\u017en\u00e9 ${c.placesLabel}`;
				} else {
					badgeTxt = `\uD83C\uDD95 Mo\u017en\u00e9 ${c.placesLabel}`;
				}

				const cardCls = 'pm-ov-card' + (isVerified ? ' verified' : (isWatchSelf ? ' watch' : ((isChanged || c.isMultiPlace) ? ' hot' : '')));
				const pillCls = 'pm-ov-pill' + (isVerified ? ' verified' : (isWatchSelf ? ' watch' : ''));
				const subHtml = `<span class="pm-ov-btn-sub pm-profit-pos">+${FH.HTML.Format(c.bestProfit)} BV</span>`;
				const rightActionHtml = c.minLock > 0
					? `<div class="pm-ov-copy-btn" data-copy="${c.minLock}" title="Kliknut\u00edm zkop\u00edruje\u0161 \u010d\u00e1stku do schr\u00e1nky (${FH.HTML.Format(c.minLock)} BV)">${isVerified ? '\uD83D\uDD12' : '\u26A1'} ${FH.HTML.Format(c.minLock)}${subHtml}</div>`
					: `<span class="pm-ov-pill watch">Otev\u0159i VB</span>`;

				h.push(`<div class="${cardCls}"><div class="pm-ov-card-head">` +
					`<span class="pm-ov-gb-name">${FH.HTML.escapeHtml(c.buildingName)}${goldTag} \u00b7 \u00far. ${c.level}\u2192${c.targetLevel}</span>` +
					`<span class="${pillCls}">${badgeTxt}</span></div>` +
					`<div class="pm-ov-prog">Pokrok: <b>${FH.HTML.Format(c.currentProgress)}</b> / ${FH.HTML.Format(c.maxProgress)} BV \u00b7 zb\u00fdv\u00e1 <b>${FH.HTML.Format(c.remainingFp)} BV</b></div>` +
					`<div class="pm-ov-card-body"><div class="pm-ov-spots">${c.spotLines.join('<br>')}</div>${rightActionHtml}</div></div>`);
			}
		}

		if (evalData.heldRows.length > 0) {
			h.push(`<div class="pm-ov-section-title">\uD83D\uDCCD Moje pozice u hr\u00e1\u010de (${evalData.heldRows.length}):</div>`);
			for (const hr of evalData.heldRows) {
				const profSign = hr.heldProfit >= 0 ? '+' : '';
				const profCls = hr.heldProfit >= 0 ? 'pm-profit-pos' : 'pm-profit-neg';
				const rowCls = hr.needsRecheck ? 'pm-ov-row held-warn' : 'pm-ov-row held';
				const plTxt = hr.heldPlace ? `P${hr.heldPlace}` : 'N\u00e1hoz';
				const fpTxt = hr.selfFp > 0 ? ` (${FH.HTML.Format(hr.selfFp)} BV)` : '';
				let secTxt = hr.isLocked ? '100% jist\u00e9' : (hr.minLockedPlace ? `ji\u0161t\u011bno min. P${hr.minLockedPlace}` : 'aktivn\u00ed vklad');
				if (hr.needsRecheck) {
					const dStr = hr.deltaFp > 0 ? ` (+${FH.HTML.Format(hr.deltaFp)} BV v budov\u011b)` : '';
					const minNote = hr.minLockedPlace ? ` (min. P${hr.minLockedPlace} jist\u00e9)` : '';
					secTxt = hr.rankDropped ? `\u26A0\uFE0F p\u0159ehozeno${dStr}${minNote} \u2014 zkontroluj!` : `nepoji\u0161t\u011bno${dStr}${minNote} \u2014 zkontroluj`;
				}
				const rightCol = hr.selfFp > 0 ? `<b class="${profCls}">${profSign}${FH.HTML.Format(hr.heldProfit)} BV</b>` : `<span style="color:#7dd3fc;font-weight:700;">${plTxt}</span>`;
				h.push(`<div class="${rowCls}"><div><b>${hr.isLocked ? '\u2705' : (hr.needsRecheck ? '\uD83D\uDD04' : '\uD83D\uDCCD')} ${FH.HTML.escapeHtml(hr.buildingName)}</b> (${hr.level}\u2192${hr.targetLevel})<br><small>${plTxt}${fpTxt} \u00b7 ${secTxt}</small></div>${rightCol}</div>`);
			}
		}

		if (evalData.unchangedIdleRows.length > 0) {
			h.push(`<button type="button" class="pm-ov-collapse" data-toggle="unchanged">${showUnchangedIdle ? '\u25BC' : '\u25B6'} \u2713 Zkontrolov\u00e1no beze zm\u011bny \u2014 net\u0159eba otv\u00edrat (${evalData.unchangedIdleRows.length})</button>`);
			if (showUnchangedIdle) {
				for (const u of evalData.unchangedIdleRows) {
					h.push(`<div class="pm-ov-row" style="opacity:0.8;"><span><b>${FH.HTML.escapeHtml(u.buildingName)}</b> (${u.level}\u2192${u.targetLevel})</span><span>${FH.HTML.Format(u.currentProgress)} / ${FH.HTML.Format(u.maxProgress)} BV</span></div>`);
				}
			}
		}

		if (evalData.otherOpenRows.length > 0) {
			h.push(`<button type="button" class="pm-ov-collapse" data-toggle="otheropen">${showOutOfRangeOpen ? '\u25BC' : '\u25B6'} Ostatn\u00ed otev\u0159en\u00e9 budovy pod limitem (${evalData.otherOpenRows.length})</button>`);
			if (showOutOfRangeOpen) {
				for (const o of evalData.otherOpenRows) {
					const missTxt = o.missingForP1 !== null ? `do limitu P1 chyb\u00ed +${FH.HTML.Format(o.missingForP1)} BV` : 'mimo dosah';
					h.push(`<div class="pm-ov-row"><div><b>${FH.HTML.escapeHtml(o.buildingName)}</b> (${o.level}\u2192${o.targetLevel})<br><small>${FH.HTML.Format(o.currentProgress)} / ${FH.HTML.Format(o.maxProgress)} BV</small></div><span style="color:#fcd34d;font-weight:700;">${missTxt}</span></div>`);
				}
			}
		}
		return h.join('');
	}

	function renderOverviewBoxContent(resultsOnly) {
		let $body = $('#pmSnipeOverviewBoxBody');
		if ($body.length === 0) $body = $('#pmSnipeOverviewBox');
		if ($body.length === 0) return;

		if (lastOverviewState) {
			const relCheck = evaluateOwnerRelation(lastOverviewState.playerId);
			if (!relCheck.allowed || relCheck.isFavorite || isFavoritePlayer(lastOverviewState.playerId)) {
				lastOverviewState = null;
				closeOverviewWindowIfOpen();
				return;
			}
			lastOverviewState.rel = relCheck;
		}

		if (!lastOverviewState || !lastOverviewState.rel?.allowed || !lastOverviewState.evalData) {
			closeOverviewWindowIfOpen();
			return;
		}

		const evalData = lastOverviewState.evalData;
		const multLabel = String(Math.round((1 + evalData.minPct / 100) * 1000) / 1000).replace('.', ',');

		if (resultsOnly && $body.find('#pm-ov-results-wrap').length > 0) {
			$body.find('#pm-ov-mult-lbl').html(`(${multLabel}&times;)`);
			$body.find('#pm-ov-results-wrap').html(buildOverviewResultsHtml(evalData));
			return;
		}

		const copperStr = String(Math.round(evalData.copperBoostPct * 10) / 10).replace('.', ',');
		const goldStr = String(Math.round(evalData.goldBoostPct * 10) / 10).replace('.', ',');
		const clanTxt = lastOverviewState.rel.clanName ? `\uD83D\uDEE1\uFE0F ${FH.HTML.escapeHtml(lastOverviewState.rel.clanName)}` : 'Bez cechu';
		const sndOn = isSnipeSoundEnabled();
		const sndBtnHtml = `<button type="button" class="pm-ov-sound-btn${sndOn ? '' : ' off'}" title="Zapnout / vypnout zvukov\u00e9 cinknut\u00ed p\u0159i n\u00e1lezu podhozu">${sndOn ? '\uD83D\uDD14 Zvuk' : '\uD83D\uDD15 Zvuk'}</button>`;

		const h = [];
		h.push(`<div class="pm-ov-banner"><div><span class="pm-ov-player-name">${FH.HTML.escapeHtml(lastOverviewState.rel.playerName)}</span><span class="pm-rel-badge">${lastOverviewState.rel.relationLabel}</span><div class="pm-ov-clan">${clanTxt}</div></div>` +
			`<div style="text-align:right;font-size:12.5px;color:#e2e8f0;"><div>M\u011b\u010f: <b>${copperStr}%</b> \u00b7 Zlato: <b>${goldStr}%</b></div>${sndBtnHtml}</div></div>`);

		h.push(`<div class="pm-ov-filter-bar"><span>Filtr tip\u016f: min.</span><div>` +
			`<input type="number" id="pm-ov-min-fp" class="pm-ov-input" min="0" step="5" value="${evalData.minFp}" title="Minim\u00e1ln\u00ed \u010dist\u00fd zisk v BV"> <span>BV a</span> ` +
			`<input type="number" id="pm-ov-min-pct" class="pm-ov-input" min="0" step="0.5" value="${evalData.minPct}" title="Minim\u00e1ln\u00ed zhodnocen\u00ed vkladu v %"> ` +
			`<span>% <small id="pm-ov-mult-lbl" style="opacity:0.85;">(${multLabel}&times;)</small></span></div></div>`);

		h.push(`<div id="pm-ov-results-wrap">${buildOverviewResultsHtml(evalData)}</div>`);
		$body.html(h.join(''));
	}

	function handleIncomingOverview(normObj, sourceType) {
		if (!normObj || !normObj.playerId) return;
		const rel = evaluateOwnerRelation(normObj.playerId);
		const isFav = Boolean(rel.isFavorite || isFavoritePlayer(normObj.playerId));

		if (!rel.allowed || isFav) {
			if (isFav || rel.reason === 'self' || rel.reason === 'guild' || rel.reason === 'guild_cached') {
				if (lastOverviewState && (lastOverviewState.playerId === normObj.playerId || lastOverviewState.rel?.isFavorite || isFavoritePlayer(lastOverviewState.playerId))) {
					lastOverviewState = null;
				}
				closeOverviewWindowIfOpen();
			}
			return;
		}

		const isNewPlayer = !lastOverviewState || lastOverviewState.playerId !== normObj.playerId;
		if (isNewPlayer) {
			showUnchangedIdle = false;
			showOutOfRangeOpen = false;
		}

		const evalData = evaluateOverviewRows(normObj.playerId, normObj.rawRows);
		lastOverviewState = { playerId: normObj.playerId, rel, rawRows: normObj.rawRows, evalData };

		if (evalData.alertKeys.length > 0) {
			const hasNewAlert = (lastChimedPlayerId !== normObj.playerId) || evalData.alertKeys.some(k => !lastChimedKeys.has(k));
			if (hasNewAlert) {
				lastChimedPlayerId = normObj.playerId;
				lastChimedKeys = new Set(evalData.alertKeys);
				playSnipeChime(false);
			}
		} else if (lastChimedPlayerId === normObj.playerId) {
			lastChimedKeys = new Set();
		}

		if ($('#OwnPartBox').length > 0) renderIntoOwnPartBox();

		if (sourceType === 'overview') {
			openOrUpdateOverviewWindow();
		} else if (sourceType === 'visit') {
			if ($('#pmSnipeOverviewBox').length > 0 || evalData.candidates.length > 0) {
				openOrUpdateOverviewWindow();
			}
		}
	}


	function roundFpVal(val) {
		return (FH.Main && typeof FH.Main.round === 'function') ? FH.Main.round(val) : Math.round(val);
	}

	function formatMultCz(mult) {
		return String(Math.round(mult * 1000) / 1000).replace('.', ',');
	}

	function formatPctCz(pct) {
		return String(Math.round(pct * 100) / 100).replace('.', ',');
	}

	function getMyGoldMultWithFallback() {
		const livePct = getMyBoostPct('gold');
		if (!Number.isNaN(livePct) && livePct > 0) {
			const liveMult = Math.round((1 + (livePct / 100)) * 10000) / 10000;
			try { FH.Storage.setItem(STORAGE_MY_GOLD_MULT_KEY, String(liveMult)); } catch (_) {}
			return liveMult;
		}
		return getSavedMyGoldMult();
	}

	function getGoldMultiplierConfig(isOwnGb) {
		const myMult = getMyGoldMultWithFallback();
		if (isOwnGb) {
			const rawOwn = FH.Storage.getItem(STORAGE_OWN_GOLD_MODE_KEY);
			const mode = (rawOwn === 'table' || rawOwn === '1.2' || rawOwn === 'mine' || rawOwn === '1.5') ? rawOwn : 'table';
			const activeMult = mode === '1.2' ? 1.2 : (mode === '1.5' ? 1.5 : myMult);
			const tolMult = mode === 'table' ? null : activeMult;
			return { isOwn: true, mode, myMult, activeMult, useTable: mode === 'table', tolMult };
		}
		const rawGuild = FH.Storage.getItem(STORAGE_GOLD_MODE_KEY);
		const mode = (rawGuild === 'table' || rawGuild === '1.2' || rawOwnGoldGuard(rawGuild)) ? rawGuild : 'table';
		const activeMult = mode === '1.2' ? 1.2 : (mode === '1.5' ? 1.5 : myMult);
		return { isOwn: false, mode, myMult, activeMult, useTable: mode === 'table', tolMult: mode === '1.5' ? 1.5 : 1.2 };
	}

	function rawOwnGoldGuard(v) {
		return v === 'mine' || v === '1.5';
	}

	function getOwnCopperModeConfig() {
		const raw = FH.Storage.getItem(STORAGE_OWN_COPPER_MODE_KEY);
		const mode = (raw === 'table' || raw === '1.9' || raw === '1.99' || raw === '2.0') ? raw : '2.0';
		const activeMult = mode === '1.9' ? 1.9 : (mode === '1.99' ? 1.99 : 2.0);
		const tolMult = mode === 'table' ? null : (mode === '1.9' ? 1.9 : 1.99);
		return { isOwn: true, mode, activeMult, useTable: mode === 'table', tolMult };
	}

	function getGuildCopperModeConfig() {
		const raw = FH.Storage.getItem(STORAGE_GUILD_COPPER_MODE_KEY);
		const mode = raw === '2.0' ? '2.0' : 'table';
		const myPct = getMyBoostPct('copper');
		const myMult = Math.max(1.9, Math.round((1 + ((myPct > 0 ? myPct : 100) / 100)) * 10000) / 10000);
		return { isOwn: false, mode, myMult, activeMult: mode === '2.0' ? 2.0 : myMult, useTable: mode === 'table', tolMult: 1.99 };
	}

	function buildGoldSwitchHtml(goldCfg) {
		if (!goldCfg) return '';
		const myLabel = formatMultCz(goldCfg.myMult);
		const scopeAttr = goldCfg.isOwn ? 'own-gold' : 'guild-gold';
		const tabTitle = goldCfg.isOwn
			? '\u010c\u00edst % \u017eiv\u011b z prav\u00e9ho sloupce tabulky Kalkula\u010dky VB'
			: 'Podle vl\u00e1kna v tabulce Hammeru: ve vl\u00e1kn\u011b 1,2 d\u00e1v\u00e1\u0161 sv\u016fj pln\u00fd bonus (ochrana ostatn\u00edch 1,2\u00d7), ve vl\u00e1kn\u011b 1,5 d\u00e1v\u00e1\u0161 1,5\u00d7';
		return `<span class="pm-gold-switch">` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === 'table' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="table" title="${tabTitle}">Tab</button>` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === '1.2' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="1.2">1,2</button>` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === 'mine' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="mine" title="M\u016fj zlat\u00fd bonus ze hry">${myLabel}</button>` +
			`<button type="button" class="pm-gold-mult-btn${goldCfg.mode === '1.5' ? ' active' : ''}" data-pm-scope="${scopeAttr}" data-gold-mode="1.5">1,5</button></span>`;
	}

	function buildOwnCopperSwitchHtml(copperCfg) {
		if (!copperCfg) return `<span class="pm-rel-badge">2,0&times;</span>`;
		return `<span class="pm-gold-switch">` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === 'table' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="table" title="\u010c\u00edst % \u017eiv\u011b z prav\u00e9ho sloupce tabulky Kalkula\u010dky VB">Tab</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '1.9' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="1.9" title="Pevn\u00fd n\u00e1sobek 1,9\u00d7 (90 %)">1,9</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '1.99' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="1.99" title="Pevn\u00fd n\u00e1sobek 1,99\u00d7 (99 % \u2014 cechovn\u00ed vl\u00e1kno 1.99x)">1,99</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '2.0' ? ' active' : ''}" data-pm-scope="own-copper" data-gold-mode="2.0" title="Pevn\u00fd n\u00e1sobek 2,0\u00d7 (100 %, tolerance od 1,99\u00d7)">2,0</button></span>`;
	}

	function buildGuildCopperSwitchHtml(copperCfg) {
		if (!copperCfg) return '';
		return `<span class="pm-gold-switch">` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === 'table' ? ' active' : ''}" data-pm-scope="guild-copper" data-gold-mode="table" title="Podle tabulky Hammeru (d\u00e1v\u00e1\u0161 sv\u016fj pln\u00fd Arc, pozice ostatn\u00edch chr\u00e1n\u011bny od 1,99\u00d7 / Tab)">Tab</button>` +
			`<button type="button" class="pm-gold-mult-btn${copperCfg.mode === '2.0' ? ' active' : ''}" data-pm-scope="guild-copper" data-gold-mode="2.0" title="Pevn\u00fd n\u00e1sobek 2,0\u00d7 (ochrana ostatn\u00edch od 1,99\u00d7)">2,0</button></span>`;
	}

	function readOwnPartTableSlots(gbKey, slotsCount, baseRewardsByPlace, fallbackMult) {
		const $tbl = $('#OwnPartBoxBody #OwnPartTable');
		const cached = Object.assign({}, ownTablePctCache[gbKey] || {});
		const out = {};
		let foundAny = false;
		const partsArcs = (typeof Parts !== 'undefined' && Array.isArray(Parts?.ArcPercents)) ? Parts.ArcPercents : null;

		if ($tbl.length > 0) {
			const stamped = $tbl.attr('data-pm-gb-key') || '';
			if (!stamped || stamped === gbKey) {
				if (!stamped) $tbl.attr('data-pm-gb-key', gbKey);
				$tbl.find('tr').each(function () {
					const $tr = $(this);
					const $cells = $tr.children('td, th');
					if ($cells.length < 3) return;
					const mPlace = /^([1-9])(?:\.|\s|$)/.exec($cells.eq(0).text().trim());
					if (!mPlace) return;
					const p = parseInt(mPlace[1], 10);
					if (Number.isNaN(p) || p < 1 || p > slotsCount) return;

					let $pctIn = $tr.find('input.arc-percent-input');
					if ($pctIn.length === 0) {
						const $allIn = $tr.find('input').filter(function () {
							const t = String(this.type || 'text').toLowerCase();
							const cls = String(this.className || '');
							return t !== 'checkbox' && t !== 'radio' && t !== 'button' && t !== 'submit' && t !== 'hidden' && !cls.includes('ext-part-input');
						});
						if ($allIn.length >= 1) $pctIn = $allIn.eq($allIn.length - 1);
					}

					let pct = NaN;
					let isLockedReadonly = false;
					if ($pctIn.length >= 1) {
						isLockedReadonly = Boolean($pctIn.hasClass('locked') || (typeof $pctIn.prop === 'function' && $pctIn.prop('readonly')));
						if (isLockedReadonly && partsArcs && typeof partsArcs[p - 1] === 'number' && !Number.isNaN(partsArcs[p - 1])) {
							pct = partsArcs[p - 1];
						} else {
							const rawPct = String($pctIn.val() ?? '').trim().replace(/\s+/g, '').replace(',', '.');
							pct = rawPct === '' ? 0 : parseFloat(rawPct);
						}
					} else if (partsArcs && typeof partsArcs[p - 1] === 'number' && !Number.isNaN(partsArcs[p - 1])) {
						pct = partsArcs[p - 1];
					}

					if (!Number.isNaN(pct) && pct >= 0) {
						const bFp = baseRewardsByPlace[p] || 0;
						const depositFp = bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100)))) : 1;
						out[p] = { pct, extraFp: 0, depositFp };
						if (!isLockedReadonly || !cached[p]) cached[p] = { pct, extraFp: 0 };
						foundAny = true;
					}
				});
			}
		} else {
			const $cf = $('#OwnPartBoxBody #costFactor');
			if ($cf.length > 0) {
				const cfPct = parseFloat(String($cf.val() ?? '').trim().replace(/\s+/g, '').replace(',', '.'));
				if (!Number.isNaN(cfPct) && cfPct >= 0) {
					for (let p = 1; p <= slotsCount; p++) {
						const bFp = baseRewardsByPlace[p] || 0;
						out[p] = { pct: cfPct, extraFp: 0, depositFp: bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (cfPct / 100)))) : 1 };
						cached[p] = { pct: cfPct, extraFp: 0 };
					}
					foundAny = true;
				}
			} else if (partsArcs && partsArcs.length > 0) {
				for (let p = 1; p <= slotsCount; p++) {
					const pct = typeof partsArcs[p - 1] === 'number' ? partsArcs[p - 1] : partsArcs[0];
					if (typeof pct === 'number' && !Number.isNaN(pct) && pct >= 0) {
						const bFp = baseRewardsByPlace[p] || 0;
						out[p] = { pct, extraFp: 0, depositFp: bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100)))) : 1 };
						cached[p] = { pct, extraFp: 0 };
						foundAny = true;
					}
				}
			}
		}

		if (foundAny) {
			if (Object.keys(ownTablePctCache).length > 40) ownTablePctCache = {};
			ownTablePctCache[gbKey] = cached;
		}

		const defPct = Math.round((fallbackMult - 1) * 10000) / 100;
		for (let p = 1; p <= slotsCount; p++) {
			if (!out[p]) {
				const bFp = baseRewardsByPlace[p] || 0;
				const c = cached[p];
				const pct = c ? c.pct : defPct;
				out[p] = { pct, extraFp: 0, depositFp: bFp > 0 ? Math.max(0, roundFpVal(bFp * (1 + (pct / 100)))) : 1 };
			}
		}
		return out;
	}

	function readHammerOwnOptions(slotsCount) {
		let lockExisting = true;
		let trustExisting = false;
		const simExts = [];
		try {
			const $lock = $('#OwnPartBox #lockexistingpayments');
			if ($lock.length > 0 && typeof $lock.prop === 'function') lockExisting = Boolean($lock.prop('checked'));
			else if (typeof Parts !== 'undefined' && typeof Parts?.LockExistingPlaces === 'boolean') lockExisting = Parts.LockExistingPlaces;

			const $trust = $('#OwnPartBox #trustexistingpayments');
			if ($trust.length > 0 && typeof $trust.prop === 'function') trustExisting = Boolean($trust.prop('checked'));
			else if (typeof Parts !== 'undefined' && typeof Parts?.TrustExistingPlaces === 'boolean') trustExisting = Parts.TrustExistingPlaces;

			const $tbl = $('#OwnPartBoxBody #OwnPartTable');
			if ($tbl.length > 0 && typeof $tbl.find === 'function') {
				for (let i = 0; i < slotsCount; i++) {
					const $ext = $tbl.find(`input.ext-part-input${i}`);
					if ($ext.length > 0) {
						const v = Math.round(parseFloat(String($ext.val() ?? '').trim().replace(',', '.')) || 0);
						if (v > 0) simExts.push(v);
					}
				}
			} else if (typeof Parts !== 'undefined' && Array.isArray(Parts?.Exts)) {
				for (let i = 0; i < slotsCount; i++) {
					const v = Math.round(parseFloat(Parts.Exts[i]) || 0);
					if (v > 0) simExts.push(v);
				}
			}
		} catch (_) {}
		return { lockExisting, trustExisting, simExts };
	}

	function getHammerLockedPlacesSet(ownerId, entityId, curLevel) {
		const out = new Set();
		try {
			if (typeof Parts !== 'undefined' && Parts && Parts.LockedMaezens) {
				const keysToTry = [];
				if (typeof Parts.GetLockKey === 'function') {
					const lk = Parts.GetLockKey();
					if (lk) keysToTry.push(lk);
				}
				if (ownerId && entityId) {
					keysToTry.push(`${ownerId}_${entityId}_${curLevel}`);
					keysToTry.push(`${ownerId}_${entityId}_${curLevel + 1}`);
				}
				for (const k of keysToTry) {
					const arr = Parts.LockedMaezens[k];
					if (Array.isArray(arr)) {
						for (const idx of arr) {
							const p = parseInt(idx, 10) + 1;
							if (!Number.isNaN(p) && p >= 1 && p <= 9) out.add(p);
						}
						break;
					}
				}
			}
		} catch (_) {}
		const $tbl = $('#OwnPartBoxBody #OwnPartTable');
		if ($tbl.length > 0 && typeof $tbl.find === 'function') {
			const $locked = $tbl.find('td.lockedPlace');
			if ($locked && typeof $locked.each === 'function') {
				$locked.each(function () {
					const m = /^([1-9])(?:\.|\s|$)/.exec($(this).text().trim());
					if (m) out.add(parseInt(m[1], 10));
				});
			}
		}
		return out;
	}

	function formatOwnSlotRange(slotsArr) {
		if (!Array.isArray(slotsArr) || slotsArr.length === 0) return '';
		const first = slotsArr[0].place;
		const last = slotsArr[slotsArr.length - 1].place;
		if (slotsArr.length === 1) return `P${first}`;
		if (slotsArr.length === 2) return `P${first}+P${last}`;
		let contiguous = true;
		for (let i = 1; i < slotsArr.length; i++) {
			if (slotsArr[i].place !== slotsArr[i - 1].place + 1) { contiguous = false; break; }
		}
		return contiguous ? `P${first}\u2013P${last}` : slotsArr.map(s => `P${s.place}`).join('+');
	}

	function computeOwnGbInsuranceState(activeSlots, extInvestors, targetFp, minAcceptFp, slotPctMap, actualRemaining, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult, baseRewardsByPlace, hammerLockedPlaces, hammerOpts) {
		const lockExisting = hammerOpts ? hammerOpts.lockExisting !== false : true;
		const trustExisting = Boolean(hammerOpts && hammerOpts.trustExisting);
		const simExts = (hammerOpts && Array.isArray(hammerOpts.simExts)) ? hammerOpts.simExts : [];

		const maezens = extInvestors.map(x => x.fp);
		let extSumExtra = 0;
		for (const sv of simExts) {
			if (sv > 0) { maezens.push(sv); extSumExtra += sv; }
		}
		maezens.sort((a, b) => b - a);
		const effRemaining = Math.max(0, actualRemaining - extSumExtra);

		if (effRemaining <= 0) {
			return { boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult, phase: 'DONE' };
		}

		let rest = effRemaining;
		const steps = [];
		for (let idx = 0; idx < activeSlots.length; idx++) {
			const p = activeSlots[idx];
			const paid = idx < maezens.length ? maezens[idx] : 0;
			const nextPaid = (idx + 1) < maezens.length ? maezens[idx + 1] : 0;
			const baseMin = baseRewardsByPlace ? (baseRewardsByPlace[p] || 0) : 0;
			const manualLock = Boolean(hammerLockedPlaces && hammerLockedPlaces.has(p) && paid > 0 && ((baseMin > 0 && paid >= baseMin) || (baseMin === 0 && paid >= 1)));
			const unbeatablyLocked = paid > 0 && (rest + nextPaid) <= paid;
			const isTaken = paid > 0 && ((minAcceptFp[p] > 0 && paid >= minAcceptFp[p]) || manualLock || unbeatablyLocked);

			if (isTaken) {
				const eigenLock = lockExisting
					? Math.max(0, Math.ceil(rest + (trustExisting ? 0 : nextPaid) - paid))
					: 0;
				rest = Math.max(0, rest - eigenLock);
				steps.push({ place: p, taken: true, paid, eigen: eigenLock });
				continue;
			}

			const want = targetFp[p] || 0;
			let rawEigen = Math.ceil(rest + (trustExisting ? 0 : paid) - (2 * want));
			if (rawEigen < 0) rawEigen = 0;
			const eigen = rawEigen;
			const restAfterEigen = Math.max(0, rest - eigen);

			if (want >= restAfterEigen) {
				const maxNoClose = Math.max(0, restAfterEigen - 1);
				steps.push({
					place: p, taken: false, pct: slotPctMap[p], want,
					deposit: restAfterEigen, maxNoClose: maxNoClose > paid ? maxNoClose : 0,
					eigen, levelsGb: true
				});
				rest = 0;
				break;
			}

			maezens.splice(idx, 0, want);
			rest = restAfterEigen - want;
			steps.push({ place: p, taken: false, pct: slotPctMap[p], want, deposit: want, maxNoClose: want, eigen, levelsGb: false });
		}

		const firstFreeIdx = steps.findIndex(s => !s.taken);
		if (firstFreeIdx < 0) {
			return { boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult, phase: 'FINISH_LEVEL', copyFp: effRemaining };
		}

		let preLockNeed = 0;
		for (let i = 0; i < firstFreeIdx; i++) preLockNeed += steps[i].eigen;
		const firstFree = steps[firstFreeIdx];
		const immediateNeed = preLockNeed + firstFree.eigen;

		if (immediateNeed > 0) {
			const securedNowSlots = [];
			if (!firstFree.levelsGb || firstFree.deposit > 0) {
				securedNowSlots.push({
					place: firstFree.place, pct: firstFree.pct,
					deposit: firstFree.levelsGb ? (firstFree.maxNoClose || firstFree.deposit) : firstFree.deposit,
					fullWant: firstFree.want, levelsGb: firstFree.levelsGb
				});
			}
			if (!firstFree.levelsGb) {
				for (let j = firstFreeIdx + 1; j < steps.length; j++) {
					const st = steps[j];
					if (st.eigen > 0) break;
					if (st.taken) continue;
					if (st.levelsGb) break;
					securedNowSlots.push({ place: st.place, pct: st.pct, deposit: st.deposit, fullWant: st.want, levelsGb: false });
				}
			}
			const secureRangeLabel = formatOwnSlotRange(securedNowSlots) || `P${firstFree.place}`;
			return {
				boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
				phase: 'SECURE_NOW', place: firstFree.place, placePct: firstFree.pct,
				expectedDeposit: firstFree.deposit, securedNowSlots, secureRangeLabel,
				hasPreLock: preLockNeed > 0, copyFp: immediateNeed
			};
		}

		if (firstFree.levelsGb) {
			return {
				boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
				phase: 'TIGHT_LEVEL', waitingPlace: firstFree.place, waitingPct: firstFree.pct,
				fullWant: firstFree.want, maxNoClose: firstFree.maxNoClose, remainingFp: effRemaining,
				copyFp: effRemaining
			};
		}

		const waitingSlots = [{ place: firstFree.place, pct: firstFree.pct, deposit: firstFree.deposit }];
		let nextFreeStep = null;
		let nextNeedFp = 0;
		let pendingInterveningLock = 0;

		for (let j = firstFreeIdx + 1; j < steps.length; j++) {
			const st = steps[j];
			if (st.taken) {
				pendingInterveningLock += st.eigen;
				continue;
			}
			const stepNeed = pendingInterveningLock + st.eigen;
			if (stepNeed > 0 || st.levelsGb) {
				if (stepNeed > 0) {
					nextFreeStep = st;
					nextNeedFp = stepNeed;
				}
				break;
			}
			waitingSlots.push({ place: st.place, pct: st.pct, deposit: st.deposit });
		}

		const secLbl = formatOwnSlotRange(waitingSlots);
		if (nextFreeStep && nextNeedFp > 0) {
			return {
				boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
				phase: 'SECURED_NEXT_POS', waitingPlace: firstFree.place, waitingPct: firstFree.pct,
				waitingDeposit: firstFree.deposit, waitingSlots, securedRangeLabel: secLbl,
				nextPlace: nextFreeStep.place, nextPct: nextFreeStep.pct,
				nextExpectedDeposit: nextFreeStep.want, copyFp: nextNeedFp
			};
		}

		const postFinishFp = rest + pendingInterveningLock;
		return {
			boxMode: 'own', lockedLevel: false, isGold, goldCfg, copperCfg, useOwnTable, targetMult, tolMult,
			phase: 'SECURED_FINISH', waitingPlace: firstFree.place, waitingPct: firstFree.pct,
			waitingDeposit: firstFree.deposit, waitingSlots, securedRangeLabel: secLbl,
			exactAfterWait: postFinishFp > 0, copyFp: postFinishFp > 0 ? postFinishFp : effRemaining
		};
	}


	const MAX_GUILD_CHAT_MESSAGES = 120;
	const MAX_RECENT_GUILD_CONVS = 8;
	const GUILD_THREAD_RATE_FALLBACK_MS = 25000;
	const GUILD_THREAD_MATCH_MAX_AGE_MS = 45 * 60 * 1000;

	const guildConvMetaById = new Map();
	const recentGuildConvsById = new Map();
	const guildChatParticipantIds = new Set();
	let activeGuildConv = null;
	let lastOpenedConvIsGuild = false;
	let lastBrowsedCategory = '';
	let guildChatMsgSeq = 0;

	function normChatMatchText(str) {
		return String(str || '')
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/\s+/g, ' ')
			.trim();
	}

	function extractCategoryKind(rawVal) {
		const rawStr = (rawVal && typeof rawVal === 'object')
			? String(rawVal.value ?? rawVal.type ?? rawVal.name ?? rawVal.id ?? '')
			: String(rawVal ?? '');
		const low = rawStr.trim().toLowerCase();
		if (low === 'guild' || low === 'clan') return 'guild';
		if (low === 'social') return 'social';
		if (low === 'official' || low === 'system' || low === 'announcements') return 'official';
		if (low === 'private' || low === 'direct') return 'private';
		return '';
	}

	function cleanGuildThreadTitle(rawTitle) {
		const cleaned = String(rawTitle || '').replace(/\s+/g, ' ').trim();
		if (!cleaned) return 'Cechovn\u00ed vl\u00e1kno';
		const chars = Array.from(cleaned);
		return chars.length > 30 ? (chars.slice(0, 29).join('').trim() + '\u2026') : cleaned;
	}

	function formatPlacesCompact(placesInput) {
		const arr = Array.from(new Set(Array.from(placesInput || []).map(n => parseInt(n, 10)).filter(n => n >= 1 && n <= 9))).sort((a, b) => a - b);
		if (arr.length === 0) return '';
		if (arr.length === 1) return `P${arr[0]}`;
		const parts = [];
		let start = arr[0];
		let prev = arr[0];
		for (let i = 1; i <= arr.length; i++) {
			const cur = arr[i];
			if (cur === prev + 1) {
				prev = cur;
				continue;
			}
			parts.push(start === prev ? `${start}` : (prev === start + 1 ? `${start}, ${prev}` : `${start}\u2013${prev}`));
			start = cur;
			prev = cur;
		}
		return parts.join(', ');
	}

	function seedGuildConvHeadersFromFH() {
		const sources = [];
		if (Array.isArray(FH.Main?.Conversations) && FH.Main.Conversations.length > 0) {
			sources.push(FH.Main.Conversations);
		}
		try {
			const raw = FH.Storage.getItem('ConversationsHeaders');
			if (raw) {
				const parsed = JSON.parse(raw);
				if (Array.isArray(parsed)) sources.push(parsed);
			}
		} catch (_) {}

		for (const list of sources) {
			for (const item of list) {
				if (!item || typeof item !== 'object' || item.id === '__lastCleanup') continue;
				const cid = parseInt(item.id, 10);
				if (!cid || Number.isNaN(cid)) continue;
				const catKind = extractCategoryKind(item.type ?? item.category);
				const title = String(item.title || '').trim();
				const prev = guildConvMetaById.get(cid);
				guildConvMetaById.set(cid, {
					type: catKind || prev?.type || '',
					title: title || prev?.title || ''
				});
			}
		}
	}

	function recordTeasersWithKind(teasersArr, catKind) {
		if (!catKind || !Array.isArray(teasersArr)) return;
		for (const t of teasersArr) {
			const cid = parseInt(t?.id ?? t?.conversationId, 10);
			if (!cid || Number.isNaN(cid)) continue;
			const itemKind = extractCategoryKind(t?.type ?? t?.category) || catKind;
			const title = String(t?.title || '').trim();
			const prevTitle = guildConvMetaById.get(cid)?.title || '';
			guildConvMetaById.set(cid, { type: itemKind, title: title || prevTitle });
			if (itemKind !== 'guild') {
				recentGuildConvsById.delete(cid);
				if (activeGuildConv && activeGuildConv.id === cid) {
					activeGuildConv = null;
					lastOpenedConvIsGuild = false;
				}
			} else if (recentGuildConvsById.has(cid) && title) {
				recentGuildConvsById.get(cid).title = title;
			}
		}
	}

	function ingestOverviewOrCategoryResponse(method, resp, reqArgs) {
		if (!resp || typeof resp !== 'object') return;
		const reqKind = extractCategoryKind(reqArgs?.[0]);
		if (reqKind) lastBrowsedCategory = reqKind;

		if (resp.category && typeof resp.category === 'object') {
			const ck = extractCategoryKind(resp.category.type ?? resp.category.category) || reqKind;
			if (ck) {
				lastBrowsedCategory = ck;
				recordTeasersWithKind(resp.category.teasers, ck);
			}
		}
		if (Array.isArray(resp.categories)) {
			for (const cObj of resp.categories) {
				const ck = extractCategoryKind(cObj?.type ?? cObj?.category ?? cObj?.id);
				if (ck && Array.isArray(cObj?.teasers)) recordTeasersWithKind(cObj.teasers, ck);
			}
		} else if (resp.categories && typeof resp.categories === 'object') {
			for (const [k, cObj] of Object.entries(resp.categories)) {
				const ck = extractCategoryKind(cObj?.type ?? k);
				const arr = Array.isArray(cObj) ? cObj : cObj?.teasers;
				if (ck && Array.isArray(arr)) recordTeasersWithKind(arr, ck);
			}
		}
		for (const [fieldKey, mappedKind] of [
			['clanTeasers', 'guild'], ['guildTeasers', 'guild'], ['clan', 'guild'], ['guild', 'guild'],
			['socialTeasers', 'social'], ['social', 'social'],
			['systemTeasers', 'official'], ['officialTeasers', 'official'], ['official', 'official'], ['system', 'official']
		]) {
			const sub = resp[fieldKey];
			if (Array.isArray(sub)) recordTeasersWithKind(sub, mappedKind);
			else if (sub && typeof sub === 'object' && Array.isArray(sub.teasers)) recordTeasersWithKind(sub.teasers, mappedKind);
		}
		if (Array.isArray(resp.teasers)) {
			const topKind = extractCategoryKind(resp.type ?? resp.category ?? resp.activeCategory)
				|| reqKind
				|| (method === 'getOverview' && (parseInt(FH.Guild?.ID, 10) > 0 || myClanId > 0) ? 'guild' : '');
			if (topKind) {
				lastBrowsedCategory = topKind;
				recordTeasersWithKind(resp.teasers, topKind);
			}
		}
	}

	function checkConvParticipantsGuildStatus(conv) {
		const pids = new Set();
		const myId = parseInt(FH.Player?.ID, 10) || 0;
		if (Array.isArray(conv?.messages)) {
			for (const m of conv.messages) {
				const pid = parseInt(m?.sender?.player_id ?? m?.player?.player_id, 10);
				if (pid > 0 && pid !== myId) pids.add(pid);
			}
		}
		if (Array.isArray(conv?.participants)) {
			for (const p of conv.participants) {
				const pid = parseInt(p?.player_id ?? p?.player?.player_id ?? p?.id ?? p, 10);
				if (pid > 0 && pid !== myId) pids.add(pid);
			}
		}
		let confirmedGuildCount = 0;
		for (const pid of pids) {
			const rel = evaluateOwnerRelation(pid);
			if (rel.reason === 'guild' || rel.reason === 'guild_cached') {
				confirmedGuildCount++;
				continue;
			}
			const d = FH.Players?.Dict?.[pid];
			const meta = playerMeta.get(pid);
			const explicitNonGuild = (d?.IsGuildMember === false) || (meta?.isGuildMember === false) || rel.allowed === true;
			if (explicitNonGuild) return { hasNonGuild: true, confirmedGuildCount };
		}
		return { hasNonGuild: false, confirmedGuildCount };
	}

	function isConfirmedGuildConversation(conv) {
		if (!conv || typeof conv !== 'object') return false;
		const cid = parseInt(conv.id, 10);
		if (!cid || Number.isNaN(cid)) return false;
		if (Array.isArray(conv.adminIds) && conv.adminIds.length === 0) return false;
		if (conv.isDirect === true || conv.isPrivate === true || conv.type === 1) return false;

		seedGuildConvHeadersFromFH();
		const meta = guildConvMetaById.get(cid);
		if (meta?.type === 'social' || meta?.type === 'official' || meta?.type === 'private') return false;
		if (meta?.type === 'guild') return true;

		if (conv.type === 3 || conv.type === 7) return true;
		if (conv.isClanConversation === true || conv.isGuildConversation === true || conv.clanOnly === true) return true;
		if (conv.clanId !== undefined && conv.clanId !== null && parseInt(conv.clanId, 10) > 0) return true;

		const directKind = extractCategoryKind(conv.category ?? conv.categoryType ?? conv.type);
		if (directKind === 'guild') return true;
		if (directKind === 'social' || directKind === 'official' || directKind === 'private') return false;

		const pStatus = checkConvParticipantsGuildStatus(conv);
		if (pStatus.hasNonGuild) {
			guildConvMetaById.set(cid, { type: 'social', title: String(conv.title || '').trim() });
			return false;
		}
		if (lastBrowsedCategory === 'social' || lastBrowsedCategory === 'official') return false;
		if (lastBrowsedCategory === 'guild') return true;
		if (Array.isArray(conv.adminIds) && conv.adminIds.length > 0 && pStatus.confirmedGuildCount >= 1 && (parseInt(FH.Guild?.ID, 10) > 0 || myClanId > 0)) {
			return true;
		}
		return false;
	}

	function normalizeConvMessage(m, assumeSelf) {
		if (!m || typeof m !== 'object') return null;
		const msgId = parseInt(m.id ?? m.messageId, 10);
		const myId = parseInt(FH.Player?.ID, 10) || 0;
		const senderObj = (m.sender && typeof m.sender === 'object') ? m.sender : ((m.player && typeof m.player === 'object') ? m.player : null);
		let senderId = parseInt(senderObj?.player_id ?? senderObj?.id ?? m.senderId ?? m.player_id, 10) || 0;
		if (senderId <= 0 && (assumeSelf || senderObj?.is_self === true || m.is_self === true || m.isSelf === true)) {
			senderId = myId;
		}
		const senderName = String(senderObj?.name || (senderId === myId ? (FH.Player?.Name || '') : '') || '').trim();
		if (senderId > 0 && senderName && !playerMeta.has(senderId)) {
			playerMeta.set(senderId, { name: senderName, isSelf: senderId === myId, isNeighbor: false, isFriend: false, isGuildMember: undefined, clanId: null, clanName: '' });
		}
		const text = String(m.text ?? '').trim();
		const attachment = (m.attachment && typeof m.attachment === 'object') ? m.attachment : null;
		if (!text && !attachment) return null;
		const attSig = attachment
			? `${attachment.type?.value ?? attachment.type ?? ''}:${attachment.cityEntityId ?? attachment.city_entity_id ?? ''}:${attachment.level ?? ''}:${attachment.cityMapEntityId ?? attachment.entityId ?? ''}`
			: '';
		return {
			id: (!Number.isNaN(msgId) && msgId > 0) ? msgId : 0,
			seq: ++guildChatMsgSeq,
			senderId,
			senderName: senderName || (senderId > 0 ? (playerMeta.get(senderId)?.name || FH.Players?.Dict?.[senderId]?.PlayerName || `Hr\u00e1\u010d #${senderId}`) : ''),
			text,
			attachment,
			attSig,
			ingestedAt: Date.now()
		};
	}

	function mergeMessagesIntoGuildConv(rec, rawMsgs, reverseUntaggedBatch, assumeSelf) {
		if (!rec || !Array.isArray(rawMsgs) || rawMsgs.length === 0) return false;
		const list = reverseUntaggedBatch ? rawMsgs.slice().reverse() : rawMsgs;
		const isSingleIncremental = list.length === 1;
		let changed = false;

		for (const raw of list) {
			const norm = normalizeConvMessage(raw, assumeSelf);
			if (!norm) continue;
			if (isSingleIncremental && rec.messages.length > 0) {
				const tailStart = Math.max(0, rec.messages.length - 4);
				let dupEntry = null;
				for (let t = rec.messages.length - 1; t >= tailStart; t--) {
					const prev = rec.messages[t];
					if (
						prev.senderId === norm.senderId &&
						prev.text === norm.text &&
						prev.attSig === norm.attSig &&
						(norm.id === 0 || prev.id === 0 || prev.id === norm.id) &&
						Math.abs(norm.ingestedAt - (prev.ingestedAt || 0)) < 4500
					) {
						dupEntry = prev;
						break;
					}
				}
				if (dupEntry) {
					if (dupEntry.id === 0 && norm.id > 0) {
						rec.msgMap.delete(`seq_${dupEntry.seq}`);
						dupEntry.id = norm.id;
						rec.msgMap.set(`id_${dupEntry.id}`, dupEntry);
						changed = true;
					}
					continue;
				}
			}
			const key = norm.id > 0 ? `id_${norm.id}` : `seq_${norm.seq}`;
			const existing = rec.msgMap.get(key);
			if (existing) {
				if (existing.text !== norm.text || Boolean(existing.attachment) !== Boolean(norm.attachment)) {
					existing.text = norm.text;
					existing.attachment = norm.attachment || existing.attachment;
					existing.attSig = norm.attSig || existing.attSig;
					changed = true;
				}
			} else {
				rec.msgMap.set(key, norm);
				changed = true;
			}
		}

		if (!changed) return false;
		const all = Array.from(rec.msgMap.values());
		all.sort((a, b) => (a.id > 0 && b.id > 0 && a.id !== b.id) ? (a.id - b.id) : (a.seq - b.seq));
		if (all.length > MAX_GUILD_CHAT_MESSAGES) {
			const trimmed = all.slice(all.length - MAX_GUILD_CHAT_MESSAGES);
			rec.msgMap.clear();
			for (const item of trimmed) {
				rec.msgMap.set(item.id > 0 ? `id_${item.id}` : `seq_${item.seq}`, item);
			}
			rec.messages = trimmed;
		} else {
			rec.messages = all;
		}
		rec.updatedAt = Date.now();
		return true;
	}

	function ingestConversationOpen(conv) {
		if (!isConfirmedGuildConversation(conv)) {
			lastOpenedConvIsGuild = false;
			activeGuildConv = null;
			return false;
		}
		const cid = parseInt(conv.id, 10);
		const metaTitle = guildConvMetaById.get(cid)?.title || '';
		const title = String(conv.title || metaTitle || '').trim();
		guildConvMetaById.set(cid, { type: 'guild', title });

		let rec = recentGuildConvsById.get(cid);
		if (!rec) {
			rec = { id: cid, isGuild: true, title, msgMap: new Map(), messages: [], openedAt: Date.now(), closedAt: 0, updatedAt: Date.now() };
		} else {
			if (title) rec.title = title;
			rec.openedAt = Date.now();
			rec.closedAt = 0;
			rec.updatedAt = Date.now();
			recentGuildConvsById.delete(cid);
		}
		recentGuildConvsById.set(cid, rec);
		while (recentGuildConvsById.size > MAX_RECENT_GUILD_CONVS) {
			const oldestKey = recentGuildConvsById.keys().next().value;
			recentGuildConvsById.delete(oldestKey);
		}

		if (Array.isArray(conv.messages) && conv.messages.length > 0) {
			const firstId = parseInt(conv.messages[0]?.id, 10) || 0;
			const lastId = parseInt(conv.messages[conv.messages.length - 1]?.id, 10) || 0;
			if (firstId === 0 && lastId === 0 && rec.msgMap.size > 0) {
				rec.msgMap.clear();
				rec.messages = [];
			}
			const newestFirst = conv.messages.length > 1 && (firstId > lastId || (firstId === 0 && lastId === 0));
			mergeMessagesIntoGuildConv(rec, conv.messages, newestFirst, false);
		}

		activeGuildConv = rec;
		lastOpenedConvIsGuild = true;
		if (Array.isArray(conv.participants)) {
			for (const p of conv.participants) { const pid = parseInt(p?.player_id ?? p?.player?.player_id ?? p?.id ?? p, 10); if (pid > 0) guildChatParticipantIds.add(pid); }
		}
		for (const m of rec.messages.slice(-20)) { if (m.senderId > 0 && FH.Players?.Dict?.[m.senderId]?.IsGuildMember !== false) guildChatParticipantIds.add(m.senderId); }
		return true;
	}

	function setupGuildChatTrackers() {
		seedGuildConvHeadersFromFH();
		if (FH.Main?.OpenConversation) {
			ingestConversationOpen(FH.Main.OpenConversation);
		}
		window.addEventListener('forgehammer#StartUpDone', () => {
			seedGuildConvHeadersFromFH();
			if (FH.Main?.OpenConversation) ingestConversationOpen(FH.Main.OpenConversation);
		}, { once: true, passive: true });

		FH.proxy.addHandler('ConversationService', 'all', (data, postData) => {
			const m = data?.requestMethod;
			const resp = data?.responseData;
			if (!m) return;
			const reqArgs = extractMatchingRequestData(postData, m);

			if (m === 'getOverview' || m === 'getOverviewForCategory' || m === 'getCategory' || m === 'getTeasers') {
				ingestOverviewOrCategoryResponse(m, resp, reqArgs);
				return;
			}
			if (m === 'getConversation') {
				ingestConversationOpen(resp);
				if ($('#OwnPartBoxBody').length > 0) scheduleActiveBoxRefresh(25);
				return;
			}
			if (m === 'getMessages') {
				const msgs = Array.isArray(resp) ? resp : resp?.messages;
				if (!Array.isArray(msgs) || msgs.length === 0) return;
				const cid = parseInt(reqArgs?.[0]?.conversationId ?? reqArgs?.[0] ?? msgs[0]?.conversationId, 10) || activeGuildConv?.id || 0;
				const rec = cid ? recentGuildConvsById.get(cid) : null;
				if (!rec) return;
				const firstId = parseInt(msgs[0]?.id, 10) || 0;
				const lastId = parseInt(msgs[msgs.length - 1]?.id, 10) || 0;
				const newestFirst = msgs.length > 1 && (firstId > lastId || (firstId === 0 && lastId === 0));
				if (mergeMessagesIntoGuildConv(rec, msgs, newestFirst, false) && $('#OwnPartBoxBody').length > 0) {
					scheduleActiveBoxRefresh(25);
				}
				return;
			}
			if (m === 'sendMessage') {
				const reqCid = parseInt(reqArgs?.[0]?.conversationId ?? reqArgs?.[0], 10) || 0;
				const cid = parseInt(resp?.conversationId ?? resp?.conversation_id, 10) || reqCid || (lastOpenedConvIsGuild ? activeGuildConv?.id : 0) || 0;
				const rec = cid ? recentGuildConvsById.get(cid) : null;
				if (!rec) return;
				const reqText = typeof reqArgs?.[1] === 'string'
					? reqArgs[1]
					: (typeof reqArgs?.[0]?.text === 'string' ? reqArgs[0].text : (typeof reqArgs?.[0] === 'string' ? reqArgs[0] : ''));
				const msgObj = (resp && typeof resp === 'object' && !Array.isArray(resp) && (resp.text !== undefined || resp.attachment))
					? resp
					: (reqText ? { text: reqText } : null);
				if (msgObj && mergeMessagesIntoGuildConv(rec, [msgObj], false, true) && $('#OwnPartBoxBody').length > 0) {
					scheduleActiveBoxRefresh(20);
				}
				return;
			}
			if (m === 'markMessageRead') {
				if (activeGuildConv && activeGuildConv.closedAt === 0) {
					activeGuildConv.closedAt = Date.now();
				}
			}
		});

		if (typeof FH.proxy.addWsHandler === 'function') {
			FH.proxy.addWsHandler('ConversationService', 'getNewMessage', (data) => {
				const raw = data?.responseData ?? data;
				if (!raw || typeof raw !== 'object') return;
				const msg = Array.isArray(raw)
					? (typeof raw[1] === 'object' ? raw[1] : raw[0])
					: (raw.message && typeof raw.message === 'object' ? raw.message : raw);
				if (!msg || typeof msg !== 'object') return;
				const arrCid = Array.isArray(raw) && typeof raw[0] === 'number' ? raw[0] : 0;
				const cid = parseInt(msg.conversationId ?? msg.conversation_id ?? raw.conversationId ?? raw.conversation_id ?? arrCid, 10)
					|| (lastOpenedConvIsGuild && activeGuildConv && activeGuildConv.closedAt === 0 ? activeGuildConv.id : 0)
					|| 0;
				const rec = cid ? recentGuildConvsById.get(cid) : null;
				if (!rec) return;
				if (mergeMessagesIntoGuildConv(rec, [msg], false, false) && $('#OwnPartBoxBody').length > 0) {
					scheduleActiveBoxRefresh(20);
				}
			});
		}
	}


	const RESERVED_GB_SHORT_TOKENS = new Set([
		'bv', 'fp', 'xp', 'vb', 'ok', 'jj', 'nn', 'ne', 'jo', 'pls', 'plz',
		'dik', 'diky', 'thx', 'vse', 'all', 'full', 'od', 'do', 'za', 'na', 'po', 've', 'ze'
	]);

	const EXTRA_GB_NICKNAMES = [
		{ match: 'observator', short: ['obs'], words: ['observ'] },
		{ match: 'casska', short: ['ck'], words: ['cask', 'cassk', 'katedral'] },
		{ match: 'letajici ostrov', short: ['lo'], words: ['ostrov'] },
		{ match: 'arkticka oranzerie', short: ['ao'], words: ['oranz'] },
		{ match: 'castel del monte', short: ['cdm'], words: ['castel', 'kastel', 'monte'] },
		{ match: 'socha dia', short: ['sd'], words: ['diov', 'zeus', 'dia'] },
		{ match: 'alcatraz', short: ['alc', 'alk'], words: ['alca', 'alka', 'alcatraz'] },
		{ match: 'terakotova armada', short: ['ta'], words: ['terakot', 'tera'] },
		{ match: 'hrad himeji', short: ['hh'], words: ['himeji', 'himej'] },
		{ match: 'modra galaxie', short: ['mg'], words: ['galax'] },
		{ match: 'vesmirny transporter', short: ['vt'], words: ['transport', 'transp'] },
		{ match: 'chram relikvii', short: ['cr', 'chr'], words: ['relikv'] },
		{ match: 'chram vasila', short: ['chvb', 'cvb'], words: ['vasil'] },
		{ match: 'mys canaveral', short: ['mc'], words: ['canaveral', 'mys'] },
		{ match: 'alexandrijsky majak', short: ['am'], words: ['majak', 'alexandr'] },
		{ match: 'hagia sophia', short: ['hs'], words: ['hagi', 'sophi'] },
		{ match: 'babylonska vez', short: ['bab'], words: ['babylon', 'babyl'] },
		{ match: 'destny prales', short: ['dp'], words: ['prales'] },
		{ match: 'semenna banka', short: ['sb'], words: ['semenn', 'semenk'] },
		{ match: 'projekt virgo', short: ['pv'], words: ['virgo'] },
		{ match: 'hvezdny pozorovatel', short: ['hp'], words: ['pozorovatel'] },
		{ match: 'jadro umele inteligence', short: ['jui', 'ai'], words: ['jadro'] },
		{ match: 'kraken', short: ['krak'], words: ['kraken'] },
		{ match: 'inovacni vez', short: ['iv'], words: ['inovac'] },
		{ match: 'frontenac', short: ['cf', 'chf'], words: ['frontenac', 'front'] },
		{ match: 'atomium', short: ['atom'], words: ['atomi'] },
		{ match: 'dynamicka vez', short: ['dv'], words: ['dynamick'] },
		{ match: 'vez smiru', short: ['vs'], words: ['smir'] },
		{ match: 'pegas', short: ['peg'], words: ['pegas'] },
		{ match: 'hydra', short: ['hyd'], words: ['hydr'] },
		{ match: 'kentaur', short: ['ken'], words: ['kentaur'] },
		{ match: 'sifon roztristeneho', short: ['sro', 'sr', 'sif'], words: ['sifon', 'roztrist'] },
		{ match: 'katalyzator', short: ['kk', 'kat'], words: ['katalyz', 'katal'] },
		{ match: 'valecna lod', short: ['hvl', 'vl', 'lod'], words: ['valecn', 'hvezdn'] }
	];

	function extractGbAttachmentInfo(msg) {
		const att = msg?.attachment;
		if (!att || typeof att !== 'object') return null;
		const attType = String(att.type?.value ?? att.type ?? '').trim().toLowerCase();
		const cityEntityId = String(att.cityEntityId || att.city_entity_id || '').trim();
		if (attType !== 'great_building' && !(cityEntityId && attType.includes('building'))) return null;
		const ownerId = parseInt(att.player?.player_id ?? att.player_id ?? att.playerId ?? att.ownerId, 10) || msg.senderId || 0;
		const entityId = parseInt(att.cityMapEntityId ?? att.entityId ?? att.entity_id, 10) || 0;
		const rawLv = att.level;
		const level = (rawLv !== undefined && rawLv !== null && rawLv !== '' && !Number.isNaN(parseInt(rawLv, 10)))
			? parseInt(rawLv, 10)
			: null;
		const rawName = String(att.name || att.buildingName || '').trim();
		return { ownerId, entityId, cityEntityId, level, rawName };
	}

	function isMatchingGbAttachment(msg, ownerId, entityIdNum, cityEntityIdStr, curLevel, allowNextLevel) {
		const info = extractGbAttachmentInfo(msg);
		if (!info || info.ownerId !== ownerId) return false;
		const sameBuilding = (info.cityEntityId && cityEntityIdStr)
			? (info.cityEntityId === cityEntityIdStr)
			: Boolean(info.entityId > 0 && entityIdNum > 0 && info.entityId === entityIdNum);
		if (!sameBuilding) return false;
		if (info.level !== null && curLevel > 0) {
			if (info.level === curLevel) return true;
			if (allowNextLevel && info.level === curLevel + 1) return true;
			return false;
		}
		return true;
	}

	function stemCzechGbWord(w) {
		if (w.length < 6) return w;
		const stemmed = w.replace(/(?:ova|ovy|ove|eho|emu|nim|ami|ech|ou|ka|ky|ku|ce|ci|ie|ii|a|e|i|o|u|y)$/, '');
		return stemmed.length >= 4 ? stemmed : w;
	}

	function buildGbAliasProfile(cityEntityId, fallbackName) {
		const fullName = resolveBuildingName(cityEntityId, fallbackName || '');
		const normFull = normChatMatchText(fullName);
		const shortSet = new Set();
		const wordSet = new Set();

		const words = normFull.split(/[^a-z0-9]+/).filter(Boolean);
		if (words.length === 1 && words[0].length === 3 && !RESERVED_GB_SHORT_TOKENS.has(words[0])) {
			shortSet.add(words[0]);
			if (words[0] === 'arc') shortSet.add('ark');
		}
		if (words.length >= 2) {
			let initBasic = '';
			let initCh = '';
			for (const w of words) {
				if (w === 'del' || w === 'of' || w === 'the') continue;
				initBasic += w[0];
				initCh += w.startsWith('ch') ? 'ch' : w[0];
			}
			if (initBasic.length >= 2 && initBasic.length <= 5 && !RESERVED_GB_SHORT_TOKENS.has(initBasic)) shortSet.add(initBasic);
			if (initCh.length >= 2 && initCh.length <= 5 && !RESERVED_GB_SHORT_TOKENS.has(initCh)) shortSet.add(initCh);
		}

		for (const w of words) {
			if (w.length >= 4 && !RESERVED_GB_SHORT_TOKENS.has(w)) {
				wordSet.add(w);
				wordSet.add(stemCzechGbWord(w));
			}
		}

		for (const rule of EXTRA_GB_NICKNAMES) {
			if (normFull.includes(rule.match)) {
				for (const s of rule.short) if (!RESERVED_GB_SHORT_TOKENS.has(s)) shortSet.add(s);
				for (const kw of rule.words) wordSet.add(kw);
			}
		}

		return {
			fullName,
			normFull,
			typeKey: cityEntityId || normFull,
			shorts: Array.from(shortSet),
			words: Array.from(wordSet).sort((a, b) => b.length - a.length)
		};
	}

	function findProfileSpansInText(normText, profile) {
		const spans = [];
		for (const kw of profile.words) {
			const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			const re = new RegExp(`(?:^|[^a-z])(${esc}[a-z]*)`, 'g');
			let m;
			while ((m = re.exec(normText)) !== null) {
				const wordStart = m.index + (m[0].length - m[1].length);
				spans.push({ start: wordStart, end: wordStart + m[1].length, token: m[1] });
			}
		}
		for (const sh of profile.shorts) {
			const esc = sh.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			const re = new RegExp(`(?:^|[^a-z])(${esc})(?=$|[^a-z])`, 'g');
			let m;
			while ((m = re.exec(normText)) !== null) {
				const shStart = m.index + (m[0].length - m[1].length);
				const overlaps = spans.some(sp => shStart < sp.end && (shStart + m[1].length) > sp.start);
				if (!overlaps) spans.push({ start: shStart, end: shStart + m[1].length, token: m[1] });
			}
		}
		spans.sort((a, b) => a.start - b.start);
		return spans;
	}

	function findBatchOrdinalSpans(normText, idx, batchSize) {
		const spans = [];
		const hasDigits = /\d/.test(normText);
		const patterns = [];
		if (idx === 0) {
			patterns.push(/\b(horni)\b/g);
			if (hasDigits) patterns.push(/\b(prvni)\b/g);
			patterns.push(/(?:^|\s)(1\s*\.)(?=\s*(?:vb|budov\w*|(?:p\s*)?[1-7]\b))/g);
		} else if (idx === 1) {
			if (batchSize === 2) patterns.push(/\b(spodni|dolni|posledni)\b/g);
			else patterns.push(/\b(prostredni)\b/g);
			if (hasDigits) patterns.push(/\b(druh[aey])\b/g);
			patterns.push(/(?:^|\s)(2\s*\.)(?=\s*(?:vb|budov\w*|(?:p\s*)?[1-7]\b))/g);
		} else if (idx === 2) {
			if (batchSize === 3) patterns.push(/\b(spodni|dolni|posledni)\b/g);
			if (hasDigits) patterns.push(/\b(treti)\b/g);
			patterns.push(/(?:^|\s)(3\s*\.)(?=\s*(?:vb|budov\w*|(?:p\s*)?[1-7]\b))/g);
		} else if (idx === batchSize - 1) {
			patterns.push(/\b(spodni|dolni|posledni)\b/g);
		}
		for (const re of patterns) {
			let m;
			while ((m = re.exec(normText)) !== null) {
				const st = m.index + (m[0].length - m[1].length);
				spans.push({ start: st, end: st + m[1].length, token: m[1] });
			}
		}
		return spans;
	}

	function extractClauseForTargetGb(rawText, targetItem, batchItems) {
		const normText = normChatMatchText(rawText);
		if (!normText) return { scope: 'none', text: '' };
		if (!Array.isArray(batchItems) || batchItems.length <= 1) {
			return { scope: 'batch', text: rawText };
		}

		const targetIdx = batchItems.indexOf(targetItem);
		const hitsByIdx = new Map();
		for (let idx = 0; idx < batchItems.length; idx++) {
			const it = batchItems[idx];
			if (!it?.profile) continue;
			const sp = [
				...findProfileSpansInText(normText, it.profile),
				...findBatchOrdinalSpans(normText, idx, batchItems.length)
			].sort((a, b) => a.start - b.start);
			if (sp.length > 0) hitsByIdx.set(idx, sp);
		}
		if (hitsByIdx.size === 0) {
			return { scope: 'batch', text: rawText };
		}

		const targetKey = targetItem.profile.typeKey;
		const matchingIdxs = [];
		for (const [idx, sp] of hitsByIdx.entries()) {
			if (idx === targetIdx || (targetIdx < 0 && batchItems[idx]?.profile?.typeKey === targetKey)) {
				matchingIdxs.push(idx);
			} else if (batchItems[idx]?.profile?.typeKey === targetKey && findProfileSpansInText(normText, targetItem.profile).length > 0) {
				matchingIdxs.push(idx);
			}
		}
		if (matchingIdxs.length === 0) {
			return { scope: 'other', text: null };
		}

		const stripSpans = (str, spList) => {
			let out = str;
			for (const sp of spList.slice().sort((a, b) => b.start - a.start)) {
				out = out.slice(0, sp.start) + ' ' + out.slice(sp.end);
			}
			return out.trim();
		};

		const distinctHitKeys = new Set(Array.from(hitsByIdx.keys()).map(i => `${batchItems[i]?.profile?.typeKey || i}_${findBatchOrdinalSpans(normText, i, batchItems.length).length > 0 ? i : 't'}`));
		if (distinctHitKeys.size === 1) {
			return { scope: 'direct', text: stripSpans(normText, hitsByIdx.get(matchingIdxs[0])) };
		}

		const segments = normText.split(/[,;/|\n]+/);
		if (segments.length > 1) {
			const matchingSegs = [];
			for (const seg of segments) {
				const tSpans = [
					...findProfileSpansInText(seg, targetItem.profile),
					...(targetIdx >= 0 ? findBatchOrdinalSpans(seg, targetIdx, batchItems.length) : [])
				];
				if (tSpans.length > 0) matchingSegs.push(stripSpans(seg, tSpans));
			}
			if (matchingSegs.length > 0) {
				return { scope: 'direct', text: matchingSegs.join(' ') };
			}
		}

		const allSpans = [];
		for (const [idx, spList] of hitsByIdx.entries()) {
			const isTarget = matchingIdxs.includes(idx);
			for (const sp of spList) allSpans.push({ isTarget, start: sp.start, end: sp.end });
		}
		allSpans.sort((a, b) => a.start - b.start);
		const prefixBeforeFirst = normText.slice(0, allSpans[0].start);
		const numbersBeforeAlias = /\d/.test(prefixBeforeFirst) && !/\d/.test(normText.slice(allSpans[allSpans.length - 1].end));

		const pieces = [];
		for (let i = 0; i < allSpans.length; i++) {
			if (!allSpans[i].isTarget) continue;
			const segStart = numbersBeforeAlias ? (i > 0 ? allSpans[i - 1].end : 0) : allSpans[i].end;
			const segEnd = numbersBeforeAlias ? allSpans[i].start : ((i + 1) < allSpans.length ? allSpans[i + 1].start : normText.length);
			pieces.push(normText.slice(segStart, segEnd));
		}
		return { scope: 'direct', text: pieces.join(' ').trim() };
	}


	function findOwnerAttachmentBatch(msgs, anchorIdx, ownerId) {
		const makeItem = (idx) => {
			const info = extractGbAttachmentInfo(msgs[idx]);
			if (!info || info.ownerId !== ownerId) return null;
			return {
				msgIdx: idx,
				ownerId: info.ownerId,
				entityId: info.entityId,
				cityEntityId: info.cityEntityId,
				level: info.level,
				profile: buildGbAliasProfile(info.cityEntityId, info.rawName)
			};
		};

		const centerItem = makeItem(anchorIdx);
		if (!centerItem) return { items: [], targetBatchPos: 0, startMsgIdx: anchorIdx, endMsgIdx: anchorIdx };

		const canBridgeOwnerNote = (noteMsg, adjProfileA, adjProfileB) => {
			if (!noteMsg || noteMsg.senderId !== ownerId) return false;
			const nt = normChatMatchText(noteMsg.text || '');
			if (!nt) return false;
			if (/\b(vsude|oboje|obe|vsechny|vsech|komplet|\d+\s*x)\b/.test(nt)) return true;
			if (adjProfileA && findProfileSpansInText(nt, adjProfileA).length > 0) return true;
			if (adjProfileB && findProfileSpansInText(nt, adjProfileB).length > 0) return true;
			return false;
		};

		const before = [];
		let pendingNote = null;
		let prevProfile = centerItem.profile;
		for (let i = anchorIdx - 1; i >= 0 && before.length < 11; i--) {
			const info = extractGbAttachmentInfo(msgs[i]);
			if (info) {
				if (info.ownerId !== ownerId) break;
				const cand = makeItem(i);
				if (pendingNote && !canBridgeOwnerNote(pendingNote, cand.profile, prevProfile)) break;
				before.push(cand);
				prevProfile = cand.profile;
				pendingNote = null;
				continue;
			}
			if (msgs[i]?.senderId !== ownerId || pendingNote !== null) break;
			pendingNote = msgs[i];
		}
		before.reverse();

		const after = [];
		pendingNote = null;
		prevProfile = centerItem.profile;
		for (let i = anchorIdx + 1; i < msgs.length && (before.length + 1 + after.length) < 12; i++) {
			const info = extractGbAttachmentInfo(msgs[i]);
			if (info) {
				if (info.ownerId !== ownerId) break;
				const cand = makeItem(i);
				if (pendingNote && !canBridgeOwnerNote(pendingNote, prevProfile, cand.profile)) break;
				after.push(cand);
				prevProfile = cand.profile;
				pendingNote = null;
				continue;
			}
			if (msgs[i]?.senderId !== ownerId || pendingNote !== null) break;
			pendingNote = msgs[i];
		}

		const items = [...before, centerItem, ...after];
		const targetBatchPos = before.length;
		return {
			items,
			targetBatchPos,
			startMsgIdx: items[0].msgIdx,
			endMsgIdx: items[items.length - 1].msgIdx
		};
	}

	function didSelfAlreadyHoldInOtherBatchGb(ownerId, batchItem, place) {
		try {
			ensureInspectedLoaded();
			for (const rec of Object.values(knownSelfContribs || {})) {
				if (!rec || parseInt(rec.ownerId, 10) !== ownerId) continue;
				if (parseInt(rec.selfPlace, 10) !== place) continue;
				const recLv = parseInt(rec.level, 10) || 0;
				const levelOk = (batchItem.level === null || !(batchItem.level > 0) || (recLv > 0 && recLv === batchItem.level));
				if (!levelOk) continue;
				const sameEntity = batchItem.entityId > 0 && parseInt(rec.entityId, 10) === batchItem.entityId;
				const sameCityType = Boolean(batchItem.cityEntityId && rec.cityEntityId === batchItem.cityEntityId);
				if (sameEntity || sameCityType) return true;
			}
			for (const [k, snap] of Object.entries(inspectedGbs || {})) {
				if (!snap || !k.startsWith(`${ownerId}_`)) continue;
				if (parseInt(snap.selfPlace, 10) !== place || !(snap.selfFp > 0)) continue;
				const snapLv = parseInt(snap.level, 10) || 0;
				const levelOk = (batchItem.level === null || !(batchItem.level > 0) || (snapLv > 0 && snapLv === batchItem.level));
				if (!levelOk) continue;
				const snapEntId = parseInt(k.split('_')[1], 10) || 0;
				const sameEntity = batchItem.entityId > 0 && snapEntId === batchItem.entityId;
				const sameCityType = Boolean(batchItem.cityEntityId && snap.cityEntityId === batchItem.cityEntityId);
				if (sameEntity || sameCityType) return true;
			}
		} catch (_) {}
		return false;
	}

	function resolvePoolClaimsForTargetBatchGb(batch, slotsCount, directByBatchPos, poolTokensByPlace, liveState, myId) {
		const batchSize = batch.items.length;
		const targetPos = batch.targetBatchPos;
		const ownerId = batch.items[targetPos]?.ownerId || 0;
		const targetDirectMap = directByBatchPos[targetPos] || new Map();
		const outMap = new Map();
		for (const dc of targetDirectMap.values()) {
			outMap.set(`${dc.playerId}_${dc.place}`, dc);
		}
		let myLiveHeldOnTarget = 0;
		if (myId > 0 && liveState?.holderByPlace) {
			for (const [pl, pid] of liveState.holderByPlace.entries()) {
				if (pid === myId && (myLiveHeldOnTarget === 0 || pl < myLiveHeldOnTarget)) myLiveHeldOnTarget = pl;
			}
		}

		for (let p = 1; p <= slotsCount; p++) {
			const tokens = (poolTokensByPlace.get(p) || []).slice();
			if (tokens.length === 0) continue;

			const gbAssigned = new Array(batchSize).fill(null);
			for (let k = 0; k < batchSize; k++) {
				for (const dc of (directByBatchPos[k] || new Map()).values()) {
					if (dc.place === p) {
						gbAssigned[k] = { playerId: dc.playerId, direct: true };
						break;
					}
				}
			}
			if (gbAssigned[targetPos]) continue;

			const usedTokenIdx = new Set();

			const liveHolderPid = liveState?.holderByPlace?.get(p) || 0;
			if (liveHolderPid > 0) {
				const tIdx = tokens.findIndex((t, idx) => !usedTokenIdx.has(idx) && t.playerId === liveHolderPid);
				if (tIdx >= 0) usedTokenIdx.add(tIdx);
				gbAssigned[targetPos] = {
					playerId: liveHolderPid,
					playerName: tIdx >= 0 ? tokens[tIdx].playerName : '',
					hasChatToken: tIdx >= 0,
					fulfilledLive: true
				};
			}

			let selfUsedInOtherBatchGb = false;
			for (let k = 0; k < batchSize; k++) {
				if (k === targetPos || gbAssigned[k]) continue;
				if (didSelfAlreadyHoldInOtherBatchGb(ownerId, batch.items[k], p)) {
					const selfIdx = tokens.findIndex((t, idx) => !usedTokenIdx.has(idx) && t.isSelf);
					if (selfIdx >= 0) {
						usedTokenIdx.add(selfIdx);
						gbAssigned[k] = tokens[selfIdx];
						selfUsedInOtherBatchGb = true;
					}
				}
			}

			if (!gbAssigned[targetPos] && liveState?.partialByPid && liveState.partialByPid.size > 0) {
				const partIdx = tokens.findIndex((t, idx) => !usedTokenIdx.has(idx) && !t.isSelf && (liveState.partialByPid.get(t.playerId) || 0) > 0);
				if (partIdx >= 0) {
					usedTokenIdx.add(partIdx);
					gbAssigned[targetPos] = tokens[partIdx];
				}
			}

			let freeBatchSlots = 0;
			for (let k = 0; k < batchSize; k++) {
				if (!gbAssigned[k]?.direct) freeBatchSlots++;
			}
			const withinBatchCapacity = tokens.length <= freeBatchSlots;

			const assignOrder = [];
			if (myLiveHeldOnTarget > 0 && myLiveHeldOnTarget !== p) {
				for (let k = 0; k < batchSize; k++) if (k !== targetPos) assignOrder.push(k);
				assignOrder.push(targetPos);
			} else {
				for (let k = 0; k < batchSize; k++) assignOrder.push(k);
			}

			for (const k of assignOrder) {
				if (gbAssigned[k]) continue;
				const nextIdx = tokens.findIndex((_, idx) => !usedTokenIdx.has(idx));
				if (nextIdx < 0) break;
				usedTokenIdx.add(nextIdx);
				gbAssigned[k] = tokens[nextIdx];
			}

			const chosen = gbAssigned[targetPos];
			if (chosen && !chosen.direct && chosen.playerId > 0) {
				if (!chosen.fulfilledLive || (chosen.playerId === myId && chosen.hasChatToken)) {
					outMap.set(`${chosen.playerId}_${p}`, {
						playerId: chosen.playerId,
						playerName: chosen.playerName,
						isSelf: chosen.playerId === myId,
						place: p,
						sharedBatchOk: withinBatchCapacity
					});
				}
			}

			const unusedSelfToken = tokens.find((t, idx) => !usedTokenIdx.has(idx) && t.isSelf);
			const anySelfToken = tokens.find(t => t.isSelf);
			const selfCanAlsoTargetHere = myLiveHeldOnTarget === 0 || myLiveHeldOnTarget === p || Boolean(unusedSelfToken);
			if (liveHolderPid === 0 && !chosen?.direct && !selfUsedInOtherBatchGb && selfCanAlsoTargetHere && anySelfToken && !outMap.has(`${myId}_${p}`)) {
				outMap.set(`${myId}_${p}`, {
					playerId: myId,
					playerName: anySelfToken.playerName,
					isSelf: true,
					place: p,
					sharedBatchOk: withinBatchCapacity
				});
			}
		}

		return Array.from(outMap.values());
	}


	function parseGuildChatPositions(rawText, slotsCount, mode, contextHints) {
		const raw = String(rawText || '').trim();
		if (!raw) return { places: [], sequencePlaces: [], repeatCount: 1, appliesToAllBatch: false, isAll: false, isCancel: false };

		const normRaw = normChatMatchText(raw);
		const isCancel = /\b(zpet|rusim|storno|sry|sorry|omyl|nic|neberu)\b/.test(normRaw);
		const appliesToAllBatch = /\b(vsude|oboje|obe|vsechny|vsech|komplet)\b/.test(normRaw);

		let textWithoutRates = normRaw
			.replace(/\(\s*[\d\s.,]+\s*\)/g, ' ')
			.replace(/\[\s*[\d\s.,]+\s*\]/g, ' ')
			.replace(/\b[12][.,](?:0\d*|8\d*|9\d*)\s*(?:x|\u00d7)?\b/g, ' ')
			.replace(/\b[12][.,]\d+\s*(?:x|\u00d7)\b/g, ' ')
			.replace(/\b\d+(?:[.,]\d+)?\s*%/g, ' ');

		let repeatCount = 1;
		textWithoutRates = textWithoutRates.replace(/(?:^|[^\d.,])(\d{1,2})\s*(?:x|\u00d7|\*)(?![.,])/gi, (full, numStr) => {
			const lead = (full[0] && !/\d/.test(full[0])) ? full[0] : '';
			const n = parseInt(numStr, 10);
			if (n >= 2 && n <= 15) repeatCount = Math.max(repeatCount, n);
			return lead + ' ';
		});

		if (mode === 'offer' && /\b(vse(?:chno|chny)?|all|full|volne)\b/.test(textWithoutRates)) {
			const all = [];
			for (let p = 1; p <= slotsCount; p++) all.push(p);
			return { places: all, sequencePlaces: [], repeatCount, appliesToAllBatch: true, isAll: true, isCancel: false };
		}

		const hasExplicitP = /\bp\s*[1-7]\b/i.test(raw);
		const mentionsTarget = Boolean(
			contextHints?.directClause ||
			(contextHints?.ownerNorm && contextHints.ownerNorm.length >= 3 && normRaw.includes(contextHints.ownerNorm)) ||
			(contextHints?.gbWord && contextHints.gbWord.length >= 4 && normRaw.includes(contextHints.gbWord))
		);

		if (mode === 'claim' && !hasExplicitP && !mentionsTarget && !isCancel && repeatCount === 1 && !appliesToAllBatch && raw.length > 28) {
			return { places: [], sequencePlaces: [], repeatCount: 1, appliesToAllBatch: false, isAll: false, isCancel: false };
		}

		let cleaned = textWithoutRates
			.replace(/\b(?:lvl?|uroven|za|cca|od|do)\s*\d+\b/g, ' ')
			.replace(/\b\d+\s*(?:min|hod|h|s|sec|bv|fp|ks|sekt\w*)\b/g, ' ')
			.replace(/\b\d{2,}\b/g, ' ');

		const hasRangeSyntax = /(?:p\s*)?[1-7]\s*(?:[-\u2013\u2014~]|az|\.\.+)\s*(?:p\s*)?[1-7]\b/.test(cleaned);
		const sequencePlaces = [];
		if (!hasRangeSyntax) {
			const seqRe = /(?:^|[^\w\d]|p\s*)([1-7])(?=$|[^\w\d])/g;
			let qm;
			while ((qm = seqRe.exec(cleaned)) !== null) {
				const qv = parseInt(qm[1], 10);
				if (qv >= 1 && qv <= slotsCount) sequencePlaces.push(qv);
			}
		}

		const found = [];
		const pushPlace = (n) => {
			const v = parseInt(n, 10);
			if (v >= 1 && v <= slotsCount && !found.includes(v)) found.push(v);
		};

		cleaned = cleaned.replace(/(?:p\s*)?([1-7])\s*(?:[-\u2013\u2014~]|az|\.\.+)\s*(?:p\s*)?([1-7])\b/g, (_, a, b) => {
			const s = Math.min(parseInt(a, 10), parseInt(b, 10));
			const e = Math.max(parseInt(a, 10), parseInt(b, 10));
			for (let k = s; k <= e; k++) pushPlace(k);
			return ' ';
		});

		const singleRe = /(?:^|[^\w\d]|p\s*)([1-7])(?=$|[^\w\d])/g;
		let sm;
		while ((sm = singleRe.exec(cleaned)) !== null) {
			pushPlace(sm[1]);
		}

		return { places: found, sequencePlaces, repeatCount, appliesToAllBatch, isAll: false, isCancel };
	}

	function analyzeGuildConvForGb(convRec, ownerId, ownerName, entity, curLevel, slotsCount, liveState) {
		if (!convRec || !Array.isArray(convRec.messages) || convRec.messages.length === 0) return null;
		const msgs = convRec.messages;
		const entityIdNum = parseInt(entity?.id, 10) || 0;
		const cityEntityIdStr = String(entity?.cityentity_id || '');
		const gbFullName = resolveBuildingName(cityEntityIdStr, '');
		const ownerNorm = normChatMatchText(ownerName);
		const gbNorm = normChatMatchText(gbFullName);
		const gbWord = gbNorm.split(' ').find(w => w.length >= 4) || gbNorm;
		const baseHints = { ownerNorm, gbNorm, gbWord, directClause: false };
		const myId = parseInt(FH.Player?.ID, 10) || 0;

		let anchorIdx = -1;
		for (let i = msgs.length - 1; i >= 0; i--) {
			if (isMatchingGbAttachment(msgs[i], ownerId, entityIdNum, cityEntityIdStr, curLevel, false)) {
				anchorIdx = i;
				break;
			}
		}
		if (anchorIdx < 0) {
			for (let i = msgs.length - 1; i >= 0; i--) {
				if (isMatchingGbAttachment(msgs[i], ownerId, entityIdNum, cityEntityIdStr, curLevel, true)) {
					anchorIdx = i;
					break;
				}
			}
		}

		if (anchorIdx >= 0) {
			const batch = findOwnerAttachmentBatch(msgs, anchorIdx, ownerId);
			const batchSize = Math.max(1, batch.items.length);
			const targetPos = batch.targetBatchPos;
			const targetItem = batch.items[targetPos] || null;
			const isMultiBatch = batchSize > 1;

			const offeredSet = new Set();
			let hasExplicitOffer = false;
			let afterBatchOtherGb = false;
			const directByBatchPos = Array.from({ length: batchSize }, () => new Map());
			const poolTokensByPlace = new Map();

			const applyOwnerOfferMsg = (txt, isDirect) => {
				const parsed = parseGuildChatPositions(txt, slotsCount, 'offer', { ...baseHints, directClause: isDirect });
				if (parsed.places.length > 0) {
					hasExplicitOffer = true;
					for (const p of parsed.places) offeredSet.add(p);
					return true;
				}
				return false;
			};

			const removeSenderFromPools = (senderId) => {
				for (const arr of poolTokensByPlace.values()) {
					for (let k = arr.length - 1; k >= 0; k--) {
						if (arr[k].playerId === senderId) arr.splice(k, 1);
					}
				}
			};

			const setDirectClaim = (k, senderId, senderName, place) => {
				if (k < 0 || k >= batchSize || !(place >= 1 && place <= slotsCount)) return;
				directByBatchPos[k].set(`${senderId}_${place}`, {
					playerId: senderId,
					playerName: senderName,
					isSelf: senderId === myId,
					place
				});
			};
			const clearDirectClaimsForSender = (k, senderId) => {
				if (k < 0 || k >= batchSize) return;
				for (const key of Array.from(directByBatchPos[k].keys())) {
					if (key.startsWith(`${senderId}_`)) directByBatchPos[k].delete(key);
				}
			};
			const remainingTrackerByPos = Array.from({ length: batchSize }, () => null);
			const chainActiveByPos = Array.from({ length: batchSize }, () => false);
			const addPoolClaim = (senderId, senderName, place, copies) => {
				if (!(place >= 1 && place <= slotsCount)) return;
				if (!poolTokensByPlace.has(place)) poolTokensByPlace.set(place, []);
				const list = poolTokensByPlace.get(place);
				for (let c = 0; c < copies; c++) {
					list.push({ playerId: senderId, playerName: senderName, isSelf: senderId === myId, place });
				}
			};
			const tryConsumeChainSubtraction = (k, parsedPlaces) => {
				const minLen = chainActiveByPos[k] ? 1 : 2;
				if (parsedPlaces.length < minLen) return null;
				const baseSet = remainingTrackerByPos[k] || (offeredSet.size > 0 ? new Set(offeredSet) : null);
				if (baseSet && parsedPlaces.every(x => baseSet.has(x)) && (baseSet.size - parsedPlaces.length) === 1) {
					const newSet = new Set(parsedPlaces);
					let removedPlace = null;
					for (const bp of baseSet) { if (!newSet.has(bp)) removedPlace = bp; }
					if (removedPlace !== null) {
						remainingTrackerByPos[k] = newSet;
						chainActiveByPos[k] = true;
						return removedPlace;
					}
				}
				return null;
			};

			for (let i = batch.startMsgIdx; i < msgs.length; i++) {
				const m = msgs[i];
				const attInfo = extractGbAttachmentInfo(m);
				if (attInfo) {
					if (i > batch.endMsgIdx && !isMatchingGbAttachment(m, ownerId, entityIdNum, cityEntityIdStr, curLevel, true)) {
						afterBatchOtherGb = true;
					}
					if (!m.text || m.senderId !== ownerId || afterBatchOtherGb) continue;
				}
				if (!m.text || m.senderId <= 0) continue;

				const clauseRes = (isMultiBatch && targetItem)
					? extractClauseForTargetGb(m.text, targetItem, batch.items)
					: { scope: 'batch', text: m.text };

				if (afterBatchOtherGb && clauseRes.scope !== 'direct') {
					const nm = normChatMatchText(m.text);
					const mentionsOwner = ownerNorm.length >= 3 && nm.includes(ownerNorm);
					const mentionsGb = gbWord.length >= 4 && nm.includes(gbWord);
					if (!mentionsOwner && !mentionsGb) continue;
				}

				if (m.senderId === ownerId) {
					if (clauseRes.scope !== 'other') {
						if (applyOwnerOfferMsg(clauseRes.text ?? m.text, clauseRes.scope === 'direct')) {
							for (let k = 0; k < batchSize; k++) {
								remainingTrackerByPos[k] = new Set(offeredSet);
								chainActiveByPos[k] = false;
							}
						}
					}
					continue;
				}

				if (isMultiBatch) {
					let matchedAnySpecificGb = false;
					for (let k = 0; k < batchSize; k++) {
						const ck = extractClauseForTargetGb(m.text, batch.items[k], batch.items);
						if (ck.scope !== 'direct') continue;
						matchedAnySpecificGb = true;
						const pk = parseGuildChatPositions(ck.text ?? '', slotsCount, 'claim', { ...baseHints, directClause: true });
						if (pk.isCancel && pk.places.length === 0) {
							clearDirectClaimsForSender(k, m.senderId);
						} else if (pk.places.length === 1) {
							const removed1 = tryConsumeChainSubtraction(k, pk.places);
							const p = removed1 !== null ? removed1 : pk.places[0];
							setDirectClaim(k, m.senderId, m.senderName, p);
							if (removed1 === null && remainingTrackerByPos[k]) remainingTrackerByPos[k].delete(p);
						} else if (pk.places.length >= 2) {
							const removed = tryConsumeChainSubtraction(k, pk.places);
							if (removed !== null) {
								setDirectClaim(k, m.senderId, m.senderName, removed);
							} else if (pk.places.length <= 3) {
								for (const p of pk.places) {
									setDirectClaim(k, m.senderId, m.senderName, p);
									if (remainingTrackerByPos[k]) remainingTrackerByPos[k].delete(p);
								}
							}
						}
					}
					if (matchedAnySpecificGb) continue;
				}

				const evalText = clauseRes.text ?? m.text;
				const parsed = parseGuildChatPositions(evalText, slotsCount, 'claim', { ...baseHints, directClause: false });
				if (parsed.isCancel && parsed.places.length === 0) {
					for (let k = 0; k < batchSize; k++) clearDirectClaimsForSender(k, m.senderId);
					removeSenderFromPools(m.senderId);
					continue;
				}

				if (!isMultiBatch) {
					if (parsed.places.length === 1) {
						const removed1 = tryConsumeChainSubtraction(0, parsed.places);
						const p = removed1 !== null ? removed1 : parsed.places[0];
						setDirectClaim(0, m.senderId, m.senderName, p);
						if (removed1 === null && remainingTrackerByPos[0]) remainingTrackerByPos[0].delete(p);
					} else if (parsed.places.length >= 2) {
						const removedPlace = tryConsumeChainSubtraction(0, parsed.places);
						if (removedPlace !== null) {
							setDirectClaim(0, m.senderId, m.senderName, removedPlace);
						} else if (parsed.places.length <= 2) {
							for (const p of parsed.places) {
								setDirectClaim(0, m.senderId, m.senderName, p);
								if (remainingTrackerByPos[0]) remainingTrackerByPos[0].delete(p);
							}
						}
					}
					continue;
				}

				if (parsed.appliesToAllBatch || parsed.repeatCount >= batchSize) {
					for (const p of parsed.places) {
						for (let k = 0; k < batchSize; k++) {
							setDirectClaim(k, m.senderId, m.senderName, p);
							if (remainingTrackerByPos[k]) remainingTrackerByPos[k].delete(p);
						}
					}
					continue;
				}

				if (parsed.sequencePlaces.length === batchSize && parsed.repeatCount === 1) {
					const removed0 = parsed.places.length >= 2 ? tryConsumeChainSubtraction(targetPos, parsed.places) : null;
					if (removed0 !== null) {
						addPoolClaim(m.senderId, m.senderName, removed0, 1);
					} else {
						for (let k = 0; k < batchSize; k++) {
							const seqPlace = parsed.sequencePlaces[k];
							if (seqPlace >= 1 && seqPlace <= slotsCount) {
								setDirectClaim(k, m.senderId, m.senderName, seqPlace);
							}
						}
					}
					continue;
				}

				if (parsed.places.length >= 1) {
					const removedChain = tryConsumeChainSubtraction(targetPos, parsed.places);
					const claimPlaces = removedChain !== null ? [removedChain] : (parsed.places.length <= 2 ? parsed.places : []);
					const copies = Math.min(batchSize, Math.max(1, parsed.repeatCount));
					for (const p of claimPlaces) {
						addPoolClaim(m.senderId, m.senderName, p, copies);
					}
				}
			}

			if (!hasExplicitOffer && batch.startMsgIdx > 0) {
				const prevMsg = msgs[batch.startMsgIdx - 1];
				if (prevMsg.senderId === ownerId && !prevMsg.attachment && prevMsg.text && prevMsg.text.length <= 80) {
					const preClause = (isMultiBatch && targetItem)
						? extractClauseForTargetGb(prevMsg.text, targetItem, batch.items)
						: { scope: 'batch', text: prevMsg.text };
					if (preClause.scope !== 'other') {
						applyOwnerOfferMsg(preClause.text ?? prevMsg.text, preClause.scope === 'direct');
					}
				}
			}

			const claimsList = isMultiBatch
				? resolvePoolClaimsForTargetBatchGb(batch, slotsCount, directByBatchPos, poolTokensByPlace, liveState, myId)
				: Array.from(directByBatchPos[0].values());
			const claimsBySender = new Map();
			for (const cl of claimsList) {
				const prev = claimsBySender.get(cl.playerId);
				if (!prev || cl.place < prev.place) claimsBySender.set(cl.playerId, cl);
			}

			return {
				matchedGb: true,
				matchType: 'attachment',
				batchSize,
				batchPos: targetPos + 1,
				hasExplicitOffer,
				offeredSet,
				claimsList,
				claimsBySender
			};
		}

		if (ownerNorm.length < 3 || gbWord.length < 3) return null;
		const chainMatches = [];
		const startScan = Math.max(0, msgs.length - 25);
		for (let i = startScan; i < msgs.length; i++) {
			const m = msgs[i];
			if (!m.text) continue;
			const lines = m.text.split(/\r\n|\r|\n/);
			for (const line of lines) {
				const nl = normChatMatchText(line);
				if (nl.includes(ownerNorm) && (nl.includes(gbNorm) || nl.includes(gbWord))) {
					let tail = nl.replace(ownerNorm, ' ');
					if (gbNorm) tail = tail.replace(gbNorm, ' ');
					tail = tail.replace(gbWord, ' ');
					const parsed = parseGuildChatPositions(tail, slotsCount, 'offer', baseHints);
					chainMatches.push({ msg: m, places: parsed.places });
					break;
				}
			}
		}

		if (chainMatches.length === 0) return null;
		const latest = chainMatches[chainMatches.length - 1];
		const offeredSet = new Set(latest.places);
		const claimsBySender = new Map();
		for (let i = 1; i < chainMatches.length; i++) {
			const prevSet = new Set(chainMatches[i - 1].places);
			const curSet = new Set(chainMatches[i].places);
			const removed = [];
			for (const p of prevSet) { if (!curSet.has(p)) removed.push(p); }
			const sender = chainMatches[i].msg;
			if (removed.length === 1 && sender.senderId > 0 && sender.senderId !== ownerId) {
				claimsBySender.set(sender.senderId, { playerId: sender.senderId, playerName: sender.senderName, isSelf: sender.senderId === myId, place: removed[0] });
			}
		}
		return { matchedGb: true, matchType: 'chain', batchSize: 1, batchPos: 1, hasExplicitOffer: true, offeredSet, claimsList: Array.from(claimsBySender.values()), claimsBySender };
	}


	function detectGuildThreadRate(rawTitle, isGold) {
		const title = String(rawTitle || '').trim();
		if (!title) return null;
		let copperMult = null;
		let goldMult = null;

		const multRe = /(?:^|[^\d.,])([12][.,]\d{1,2})(?![.,]\d)\s*(?:x|\u00d7)?/gi;
		let m;
		while ((m = multRe.exec(title)) !== null) {
			const val = parseFloat(m[1].replace(',', '.'));
			if (Number.isNaN(val)) continue;
			if (val >= 1.78 && val <= 2.05) copperMult = val;
			else if (val >= 1.08 && val <= 1.75) goldMult = val;
		}
		if (copperMult === null && /(?:^|[^\d.,])2\s*(?:x|\u00d7)(?![\d])/i.test(title)) {
			copperMult = 2.0;
		}
		const pctRe = /(?:^|[^\d.,])(\d{1,3}(?:[.,]\d{1,2})?)\s*%/g;
		while ((m = pctRe.exec(title)) !== null) {
			const pct = parseFloat(m[1].replace(',', '.'));
			if (Number.isNaN(pct)) continue;
			if (pct >= 78 && pct <= 105 && copperMult === null) copperMult = Math.round((1 + (pct / 100)) * 10000) / 10000;
			else if (pct >= 8 && pct <= 75 && goldMult === null) goldMult = Math.round((1 + (pct / 100)) * 10000) / 10000;
		}

		const chosen = isGold ? goldMult : copperMult;
		if (chosen === null) return null;
		return { mult: chosen, pct: Math.round((chosen - 1) * 10000) / 100 };
	}

	function findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount, liveState) {
		if (!lastOpenedConvIsGuild || !activeGuildConv || !activeGuildConv.isGuild) return null;
		const now = Date.now();

		const candidates = [activeGuildConv];
		for (const rec of Array.from(recentGuildConvsById.values()).reverse()) {
			if (rec && rec.isGuild && rec.id !== activeGuildConv.id) candidates.push(rec);
		}

		for (const rec of candidates) {
			if (rec.closedAt > 0 && (now - rec.closedAt) > GUILD_THREAD_MATCH_MAX_AGE_MS) continue;
			const analysis = analyzeGuildConvForGb(rec, ownerId, ownerName, entity, curLevel, slotsCount, liveState);
			if (analysis && analysis.matchedGb) {
				return { convRec: rec, analysis };
			}
		}

		const freshOpenOrJustClosed = (activeGuildConv.closedAt === 0) || ((now - activeGuildConv.closedAt) <= GUILD_THREAD_RATE_FALLBACK_MS);
		if (freshOpenOrJustClosed) {
			return { convRec: activeGuildConv, analysis: null };
		}
		return null;
	}

	function peekGuildThreadRateForGb(ownerId, ownerName, entity, curLevel, isGold, slotsCount) {
		const hit = findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount, null);
		if (!hit) return null;
		return detectGuildThreadRate(hit.convRec.title, isGold);
	}

	function peekGuildClaimedPlacesByPlayer(ownerId, ownerName, entity, curLevel, slotsCount) {
		const hit = findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount, null);
		if (!hit || !hit.analysis || !hit.analysis.matchedGb) return null;
		const out = new Map();
		for (const claim of hit.analysis.claimsBySender.values()) {
			if (!claim.isSelf && claim.playerId > 0 && claim.place >= 1) {
				out.set(claim.playerId, claim.place);
			}
		}
		return out;
	}

	function resolveGuildChatDetails(ctx, occupiedByOther, myHeldSlot) {
		const { ownerId, ownerName, entity, curLevel, isGold, slotsCount, extInvestors } = ctx;
		const myId = parseInt(FH.Player?.ID, 10) || 0;
		const myPlayerName = String(
			FH.Player?.Name ||
			(myId > 0 ? (playerMeta.get(myId)?.name || FH.Players?.Dict?.[myId]?.PlayerName) : '') ||
			'Ty'
		).trim() || 'Ty';

		const heldPlaceByPid = new Map();
		const holderByPlace = new Map();
		if (myHeldSlot !== null && myHeldSlot !== undefined && myHeldSlot >= 1 && myId > 0) {
			holderByPlace.set(myHeldSlot, myId);
			heldPlaceByPid.set(myId, myHeldSlot);
		}
		for (const [placeKey, occ] of Object.entries(occupiedByOther || {})) {
			const pNum = parseInt(placeKey, 10);
			if (occ && occ.playerId > 0 && pNum >= 1) {
				holderByPlace.set(pNum, occ.playerId);
				const prev = heldPlaceByPid.get(occ.playerId);
				if (prev === undefined || pNum < prev) heldPlaceByPid.set(occ.playerId, pNum);
			}
		}
		const partialByPid = new Map();
		if (Array.isArray(extInvestors)) {
			for (const inv of extInvestors) {
				if (inv && !inv.isSelf && inv.playerId > 0 && inv.fp > 0 && !heldPlaceByPid.has(inv.playerId)) {
					partialByPid.set(inv.playerId, inv.fp);
				}
			}
		}

		const hit = findRelevantGuildConvForGb(ownerId, ownerName, entity, curLevel, slotsCount, { holderByPlace, partialByPid });
		if (!hit) return null;

		const { convRec, analysis } = hit;
		const threadRate = detectGuildThreadRate(convRec.title, isGold);
		const threadTitle = cleanGuildThreadTitle(convRec.title);
		const threadFullTitle = String(convRec.title || threadTitle).trim();

		if (!analysis || !analysis.matchedGb) {
			if (!threadRate) return null;
			return {
				convId: convRec.id,
				threadTitle,
				threadFullTitle,
				threadRate,
				myPlayerName,
				matchedGb: false,
				batchSize: 1,
				batchPos: 1,
				hasExplicitOffer: false,
				offerLabel: '',
				myClaimedPlaces: [],
				pendingOtherList: [],
				slots: {}
			};
		}

		const slots = {};
		for (let p = 1; p <= slotsCount; p++) {
			const isOffered = analysis.hasExplicitOffer ? analysis.offeredSet.has(p) : true;
			slots[p] = {
				isOffered,
				isUnoffered: Boolean(analysis.hasExplicitOffer && !isOffered),
				isMine: false,
				sharedBatchOk: false,
				otherClaims: []
			};
		}

		const myClaimedPlaces = [];
		const pendingOtherList = [];
		const allClaims = Array.isArray(analysis.claimsList) ? analysis.claimsList : Array.from(analysis.claimsBySender.values());
		for (const claim of allClaims) {
			const p = claim.place;
			if (!slots[p]) continue;
			if (claim.isSelf) {
				slots[p].isMine = true;
				if (claim.sharedBatchOk) slots[p].sharedBatchOk = true;
				if (!myClaimedPlaces.includes(p)) myClaimedPlaces.push(p);
			} else {
				const heldPlace = heldPlaceByPid.get(claim.playerId);
				const fulfilledClaim = (heldPlace !== undefined && heldPlace <= p);
				if (!fulfilledClaim && !slots[p].otherClaims.some(e => e.playerId === claim.playerId)) {
					const entry = {
						playerId: claim.playerId,
						playerName: claim.playerName || `Hr\u00e1\u010d #${claim.playerId}`,
						place: p,
						partialFp: partialByPid.get(claim.playerId) || 0,
						sharedBatchOk: Boolean(claim.sharedBatchOk)
					};
					slots[p].otherClaims.push(entry);
					pendingOtherList.push(entry);
				}
			}
		}

		myClaimedPlaces.sort((a, b) => a - b);
		pendingOtherList.sort((a, b) => a.place - b.place);

		return {
			convId: convRec.id,
			threadTitle,
			threadFullTitle,
			threadRate,
			myPlayerName,
			matchedGb: true,
			matchType: analysis.matchType,
			batchSize: analysis.batchSize || 1,
			batchPos: analysis.batchPos || 1,
			hasExplicitOffer: analysis.hasExplicitOffer,
			offerLabel: analysis.hasExplicitOffer ? formatPlacesCompact(analysis.offeredSet) : '',
			myClaimedPlaces,
			pendingOtherList,
			slots
		};
	}


	function saveAllySnapshot(ownerId, entityId, cityEntityId, curLevel, isGold, slotsCount, investedSum, totalFP, selfFp, selfPlace, isLocked, otherInvestors) {
		if (!ownerId || !entityId) return;
		ensureInspectedLoaded();
		const key = `${ownerId}_${entityId}`;
		inspectedGbs[key] = {
			cityEntityId: cityEntityId || '', level: curLevel, isGold: Boolean(isGold), slotsCount,
			invested: investedSum, total: totalFP, selfFp, selfPlace, lockedPlace: isLocked ? selfPlace : null,
			heldProfit: 0, compFps: otherInvestors.slice(0, 7).map(x => x.fp), snipes: [], ts: Date.now()
		};
		saveInspectedGbs();
		if (selfFp > 0) {
			knownSelfContribs[key] = {
				ownerId, entityId: parseInt(entityId, 10) || 0, cityEntityId: cityEntityId || '',
				buildingName: resolveBuildingName(cityEntityId, ''), level: curLevel,
				selfFp, selfPlace, seenProgress: investedSum, ts: Date.now()
			};
			saveKnownSelfContribs();
		}
	}

	function computeGuildOrAllyState(ctx) {
		const {
			boxMode, rel, ownerId, ownerName, entity, curLevel, isGold, slotsCount, goldCfg, copperCfg,
			shownMult, tolMult, activeSlots, baseRewardsByPlace, targetFp, minAcceptFp,
			investedSum, totalFP, actualRemaining, selfContribution, selfOrderPos, extInvestors, otherInvestors,
			hammerLockedPlaces
		} = ctx;

		const gbIdentityKey = `${ownerId}_${entity.id}_${curLevel}`;
		const remainingWithoutSelf = actualRemaining + selfContribution;

		function isExtLockedAtIdx(eIdx) {
			const inv = extInvestors[eIdx];
			const nextFp = (eIdx + 1) < extInvestors.length ? extInvestors[eIdx + 1].fp : 0;
			return actualRemaining < ((inv.fp + 1) - nextFp);
		}

		const claimedPlacesByPid = boxMode === 'guild'
			? peekGuildClaimedPlacesByPlayer(ownerId, ownerName, entity, curLevel, slotsCount)
			: null;

		const slotHolder = {};
		let eIdx = 0;
		let myHeldSlot = null;
		let myHeldManualLock = false;
		for (const p of activeSlots) {
			slotHolder[p] = null;
			const baseMin = baseRewardsByPlace[p] || 0;
			while (eIdx < extInvestors.length) {
				const cand = extInvestors[eIdx];
				const lockedHere = isExtLockedAtIdx(eIdx);
				const manualLockHere = Boolean(hammerLockedPlaces && hammerLockedPlaces.has(p) && baseMin > 0 && cand.fp >= baseMin);
				const claimedHigherSlot = (!cand.isSelf && claimedPlacesByPid && cand.playerId > 0)
					? (claimedPlacesByPid.get(cand.playerId) || 0)
					: 0;
				const isPartialForHigherClaim = Boolean(
					claimedHigherSlot > 0 &&
					claimedHigherSlot < p &&
					!lockedHere &&
					!manualLockHere &&
					minAcceptFp[claimedHigherSlot] > 0 &&
					cand.fp < minAcceptFp[claimedHigherSlot]
				);
				if (isPartialForHigherClaim) {
					eIdx++;
					continue;
				}
				if (cand.fp >= minAcceptFp[p] || lockedHere || manualLockHere) {
					slotHolder[p] = cand;
					if (cand.isSelf) {
						myHeldSlot = p;
						if (manualLockHere) myHeldManualLock = true;
					}
					eIdx++;
				}
				break;
			}
		}

		const occupiedByOther = {};
		const usedOtherOrders = new Set();
		for (const p of activeSlots) {
			const h = slotHolder[p];
			if (h && !h.isSelf) { occupiedByOther[p] = h; usedOtherOrders.add(h.orderPos); }
			else occupiedByOther[p] = null;
		}
		const guildChat = boxMode === 'guild' ? resolveGuildChatDetails(ctx, occupiedByOther, myHeldSlot) : null;
		const strayOthers = otherInvestors.filter(inv => !usedOtherOrders.has(inv.orderPos));
		const maxStrayFp = strayOthers.length > 0 ? strayOthers[0].fp : 0;

		function isSlotUnoffered(slotNum) {
			return Boolean(
				boxMode === 'guild' &&
				guildChat &&
				guildChat.matchedGb &&
				guildChat.hasExplicitOffer &&
				guildChat.slots &&
				guildChat.slots[slotNum]?.isUnoffered
			);
		}

		function checkPlaceSecurity(k, X, asNewOther) {
			const poolRem = asNewOther ? actualRemaining : remainingWithoutSelf;
			const comps = asNewOther ? extInvestors : otherInvestors;
			if (X <= 0) return { status: 'UNSECURED', missingFp: null };
			if (X >= poolRem) {
				return { status: 'LEVELS_GB', exceedsRemaining: X > poolRem, maxPossibleTopUp: Math.max(0, actualRemaining - 1) };
			}
			let sumNeed = 0;
			for (let j = 0; j < k; j++) {
				const comp = j < comps.length ? comps[j] : null;
				const cFp = comp ? comp.fp : 0;
				let n;
				if (cFp > X) n = 0;
				else if (cFp === X) {
					n = (!asNewOther && X === selfContribution && selfContribution > 0 && selfOrderPos < (comp ? comp.orderPos : Infinity)) ? 1 : 0;
				} else n = (X + 1) - cFp;
				if (j === k - 1 && n === 0) return { status: 'UNSECURED', missingFp: null };
				sumNeed += n;
			}
			const remAfter = poolRem - X;
			return remAfter < sumNeed ? { status: 'SECURED', missingFp: 0 } : { status: 'UNSECURED', missingFp: (remAfter - sumNeed) + 1 };
		}

		function solveMinLock(k, minX, maxX, asNewOther) {
			const poolRem = asNewOther ? actualRemaining : remainingWithoutSelf;
			let lo = Math.max(1, minX);
			let hi = Math.min(maxX, poolRem - 1);
			if (lo > hi || checkPlaceSecurity(k, hi, asNewOther).status !== 'SECURED') return null;
			while (lo < hi) {
				const mid = Math.floor((lo + hi) / 2);
				if (checkPlaceSecurity(k, mid, asNewOther).status === 'SECURED') hi = mid;
				else lo = mid + 1;
			}
			return lo;
		}

		const myHeldAlreadyLocked = Boolean(
			myHeldSlot !== null && checkPlaceSecurity(myHeldSlot, selfContribution, false).status === 'SECURED'
		);
		const fullTopUpFits = Boolean(
			myHeldSlot !== null && (targetFp[myHeldSlot] - selfContribution) <= Math.max(0, actualRemaining - 1)
		);
		const selfFullyDone = Boolean(
			myHeldSlot !== null && (
				myHeldManualLock ||
				selfContribution >= targetFp[myHeldSlot] ||
				(boxMode === 'ally' && selfContribution >= minAcceptFp[myHeldSlot]) ||
				(myHeldAlreadyLocked && (!fullTopUpFits || boxMode === 'ally' || selfContribution >= minAcceptFp[myHeldSlot]))
			)
		);
		const planSlots = activeSlots.filter(p => !slotHolder[p] || (p === myHeldSlot && !selfFullyDone));
		const plannedForSlot = {};
		let simRem = selfFullyDone ? actualRemaining : remainingWithoutSelf;
		let simUpperCap = Infinity;
		let usedSelfInSim = selfFullyDone;

		for (let idxF = 0; idxF < planSlots.length; idxF++) {
			const s = planSlots[idxF];
			for (const pAbove of activeSlots) {
				if (pAbove < s && slotHolder[pAbove]) {
					if (pAbove === myHeldSlot && !selfFullyDone) continue;
					const occ = slotHolder[pAbove];
					const capFromOcc = (!usedSelfInSim && selfContribution > 0 && selfOrderPos < occ.orderPos) ? (occ.fp - 1) : occ.fp;
					simUpperCap = Math.min(simUpperCap, capFromOcc);
				}
			}

			const fullT = targetFp[s];
			const capT = Math.min(fullT, simUpperCap);
			const slotSelfFp = (!usedSelfInSim && (s === myHeldSlot || myHeldSlot === null)) ? selfContribution : 0;
			const rawLowerFree = planSlots.slice(idxF + 1);
			const lowerFree = isSlotUnoffered(s) ? rawLowerFree : rawLowerFree.filter(lf => !isSlotUnoffered(lf));
			const mAfter = lowerFree.length;
			const sumLowerFull = lowerFree.reduce((acc, lf) => acc + Math.min(targetFp[lf], capT), 0);

			if (simRem <= 1 || capT < 1 || capT < slotSelfFp) {
				plannedForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: false, blockedClose: true, blockedOvertake: false };
				if (slotSelfFp > 0) { simRem = Math.max(0, simRem - slotSelfFp); usedSelfInSim = true; }
				continue;
			}

			if (simRem >= capT + sumLowerFull + 1) {
				plannedForSlot[s] = { deposit: capT, fullTarget: fullT, reduced: capT < fullT, blockedClose: false, blockedOvertake: false };
				simRem -= capT;
				simUpperCap = Math.min(simUpperCap, capT);
				if (slotSelfFp > 0) usedSelfInSim = true;
				continue;
			}

			let minLock;
			if (idxF === 0) {
				minLock = solveMinLock(s, Math.max(1, slotSelfFp), Math.min(capT, simRem - 1), selfFullyDone);
			} else {
				const cChall = maxStrayFp < simUpperCap ? maxStrayFp : 0;
				const candLock = Math.max(1, slotSelfFp, cChall > 0 ? (cChall + 1) : 1, Math.floor((simRem + cChall + 1) / 2));
				minLock = candLock <= Math.min(capT, simRem - 1) ? candLock : null;
			}

			if (minLock === null) {
				plannedForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: true, blockedClose: true, blockedOvertake: false };
				if (slotSelfFp > 0) { simRem = Math.max(0, simRem - slotSelfFp); usedSelfInSim = true; }
				continue;
			}

			const idealX = Math.min(capT, simRem - sumLowerFull - 1);
			const maxKeepAllLower = Math.min(capT, simRem - mAfter - 1);
			const maxNoClose = Math.min(capT, simRem - 1);
			const chosenX = idealX >= minLock ? idealX : (minLock <= maxKeepAllLower ? minLock : (minLock <= maxNoClose ? minLock : 0));

			if (chosenX <= 0) {
				plannedForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: true, blockedClose: true, blockedOvertake: false };
				if (slotSelfFp > 0) { simRem = Math.max(0, simRem - slotSelfFp); usedSelfInSim = true; }
				continue;
			}

			plannedForSlot[s] = { deposit: chosenX, fullTarget: fullT, reduced: chosenX < fullT, blockedClose: false, blockedOvertake: false };
			simRem -= chosenX;
			simUpperCap = Math.min(simUpperCap, chosenX);
			if (slotSelfFp > 0) usedSelfInSim = true;
		}

		const fullPlanForSlot = {};
		let fullWouldCloseSlot = null;
		let overtakeHigherSlot = null;
		for (let idxF = 0; idxF < planSlots.length; idxF++) {
			const s = planSlots[idxF];
			const fullT = targetFp[s];
			const isLowerAfterSelf = Boolean(myHeldSlot !== null && s > myHeldSlot);
			const slotSelfFp = (!selfFullyDone && !isLowerAfterSelf && (s === myHeldSlot || myHeldSlot === null)) ? selfContribution : 0;
			const slotPoolRem = (selfFullyDone || isLowerAfterSelf) ? actualRemaining : remainingWithoutSelf;
			let minUpperOccFp = Infinity;
			let minUpperOccPlace = null;
			for (const pAbove of activeSlots) {
				if (pAbove < s && slotHolder[pAbove]) {
					if (pAbove === myHeldSlot && !selfFullyDone) continue;
					const occ = slotHolder[pAbove];
					const capFromOcc = (!selfFullyDone && !isLowerAfterSelf && selfContribution > 0 && selfOrderPos < occ.orderPos) ? (occ.fp - 1) : occ.fp;
					if (capFromOcc < minUpperOccFp) {
						minUpperOccFp = capFromOcc;
						minUpperOccPlace = pAbove;
					}
				}
			}
			if (slotPoolRem <= 1 || fullT >= slotPoolRem) {
				fullPlanForSlot[s] = { deposit: slotSelfFp, fullTarget: fullT, reduced: false, blockedClose: true, blockedOvertake: false };
				if (fullWouldCloseSlot === null && !isSlotUnoffered(s)) fullWouldCloseSlot = s;
			} else if (fullT > minUpperOccFp) {
				fullPlanForSlot[s] = {
					deposit: slotSelfFp, fullTarget: fullT, reduced: false,
					blockedClose: false, blockedOvertake: true,
					blockedHigherPlace: minUpperOccPlace, blockedHigherFp: minUpperOccFp
				};
				if (overtakeHigherSlot === null && !isSlotUnoffered(s)) overtakeHigherSlot = s;
			} else {
				fullPlanForSlot[s] = { deposit: fullT, fullTarget: fullT, reduced: false, blockedClose: false, blockedOvertake: false };
			}
		}

		const hasRestrictedChatOffer = Boolean(
			boxMode === 'guild' && guildChat && guildChat.matchedGb && guildChat.hasExplicitOffer &&
			activeSlots.some(p => !isSlotUnoffered(p))
		);
		const relevantPlanSlots = hasRestrictedChatOffer
			? planSlots.filter(s => !isSlotUnoffered(s))
			: planSlots;
		const poolForOverfundCheck = (myHeldSlot !== null && !selfFullyDone && relevantPlanSlots.includes(myHeldSlot))
			? remainingWithoutSelf
			: actualRemaining;
		const sumRelevantFull = relevantPlanSlots.reduce((acc, s) => acc + (targetFp[s] || 0), 0);
		const overfundedMissingFp = relevantPlanSlots.length > 0
			? Math.max(0, (sumRelevantFull + 1) - poolForOverfundCheck)
			: 0;
		const isOverfunded = Boolean(
			boxMode === 'guild' &&
			relevantPlanSlots.length > 0 &&
			(overfundedMissingFp > 0 || overtakeHigherSlot !== null || fullWouldCloseSlot !== null)
		);
		const reduceEnabled = (boxMode === 'guild') ? (guildReduceEnabledGbKey === gbIdentityKey) : true;
		const activePlan = reduceEnabled ? plannedForSlot : fullPlanForSlot;

		const rows = [];
		let selfHeldSec = null;
		for (const p of activeSlots) {
			if (occupiedByOther[p]) continue;
			const baseFp = baseRewardsByPlace[p] || 0;
			if (p === myHeldSlot && selfFullyDone) {
				const sec = checkPlaceSecurity(p, selfContribution, false);
				selfHeldSec = sec;
				rows.push({ place: p, rowType: 'SELF_HELD', baseFp, fullTarget: targetFp[p], effTarget: selfContribution, selfContribution, topUp: 0, sec });
				continue;
			}

			const pl = activePlan[p];
			const effTarget = pl.deposit;
			const fullTarget = pl.fullTarget;

			if (p === myHeldSlot && (pl.blockedClose || pl.blockedOvertake || selfContribution >= effTarget)) {
				const sec = checkPlaceSecurity(p, selfContribution, false);
				selfHeldSec = sec;
				rows.push({ place: p, rowType: 'SELF_HELD', baseFp, fullTarget, effTarget: selfContribution, selfContribution, topUp: 0, sec });
			} else if (myHeldSlot !== null && p > myHeldSlot) {
				const sec = pl.blockedClose
					? { status: 'BLOCKED_CLOSE' }
					: (pl.blockedOvertake ? { status: 'BLOCKED_OVERTAKE', higherPlace: pl.blockedHigherPlace } : checkPlaceSecurity(p, effTarget, true));
				rows.push({
					place: p, rowType: 'LOWER_FREE', baseFp, fullTarget, effTarget,
					reduced: pl.reduced, blockedClose: pl.blockedClose, blockedOvertake: pl.blockedOvertake,
					blockedHigherPlace: pl.blockedHigherPlace, myHeldSlot, sec
				});
			} else if (pl.blockedOvertake) {
				rows.push({
					place: p, rowType: 'BLOCKED_OVERTAKE', baseFp, fullTarget, effTarget: 0,
					blockedHigherPlace: pl.blockedHigherPlace, blockedHigherFp: pl.blockedHigherFp,
					sec: { status: 'BLOCKED_OVERTAKE', higherPlace: pl.blockedHigherPlace }
				});
			} else if (pl.blockedClose || effTarget <= selfContribution) {
				rows.push({ place: p, rowType: 'BLOCKED_CLOSE', baseFp, fullTarget, effTarget: 0, actualRemaining, sec: { status: 'BLOCKED_CLOSE' } });
			} else {
				const topUp = effTarget - selfContribution;
				rows.push({
					place: p, rowType: 'AVAILABLE', baseFp, fullTarget, effTarget, reduced: pl.reduced,
					selfContribution, topUp, isSelfPartial: Boolean(selfContribution > 0 && (p === myHeldSlot || myHeldSlot === null)),
					sec: checkPlaceSecurity(p, effTarget, false)
				});
			}
		}

		if (boxMode === 'ally') {
			const selfRankNow = selfContribution > 0 ? (extInvestors.findIndex(x => x.isSelf) + 1) : null;
			saveAllySnapshot(ownerId, entity.id, entity.cityentity_id, curLevel, isGold, slotsCount, investedSum, totalFP, selfContribution, selfRankNow, selfHeldSec?.status === 'SECURED', otherInvestors);
		} else if (boxMode === 'guild' && myHeldSlot !== null && selfContribution > 0 && ownerId && entity?.id) {
			ensureInspectedLoaded();
			knownSelfContribs[`${ownerId}_${entity.id}`] = {
				ownerId,
				entityId: parseInt(entity.id, 10) || 0,
				cityEntityId: entity.cityentity_id || '',
				buildingName: resolveBuildingName(entity.cityentity_id, ''),
				level: curLevel,
				selfFp: selfContribution,
				selfPlace: myHeldSlot,
				seenProgress: investedSum,
				ts: Date.now()
			};
			saveKnownSelfContribs();
		}

		return {
			boxMode, rel, lockedLevel: false, gbIdentityKey, ownerId, ownerName, isGold, goldCfg, copperCfg,
			targetMult: shownMult, tolMult, selfContribution, actualRemaining, guildChat,
			isOverfunded, overfundedMissingFp, fullWouldCloseSlot, overtakeHigherSlot, reduceEnabled, rows
		};
	}


	function computeOwnOrGuildData() {
		const gb = FH.Main?.CurrentGB;
		const entity = gb?.Entity;
		const rankings = gb?.Rankings;
		if (!entity || !Array.isArray(rankings)) return null;
		if (isViewingOtherGbLevel(gb, entity)) return null;

		for (let idx = 0; idx < rankings.length; idx++) {
			const entry = rankings[idx];
			if (entry && entry.player) recordPlayerObj(entry.player, null, 'ranking');
		}

		const ownerId = parseInt(entity.player_id, 10);
		if (!ownerId || Number.isNaN(ownerId)) return null;

		const isOwnGb = Boolean(FH.Player?.ID && ownerId === parseInt(FH.Player.ID, 10));
		const rel = isOwnGb ? { allowed: false, reason: 'self' } : evaluateOwnerRelation(ownerId);
		const isGuildGb = !isOwnGb && (rel.reason === 'guild' || rel.reason === 'guild_cached');
		const isAllyGb = !isOwnGb && !isGuildGb && Boolean(rel.isFavorite || isFavoritePlayer(ownerId));
		if (!isOwnGb && !isGuildGb && !isAllyGb) return null;

		const boxMode = isOwnGb ? 'own' : (isGuildGb ? 'guild' : 'ally');
		const curLevel = parseInt(entity.level, 10) || 0;
		const maxLevel = getLiveEntityMaxLevel(entity, isOwnGb);
		const isGold = isGoldTierForLevel(entity.cityentity_id, curLevel, gb.Tier || entity.tier, true, rankings);
		const slotsCount = getSlotsCountForGb(entity.cityentity_id, curLevel, isGold, true, rankings);

		const goldCfg = isGold ? getGoldMultiplierConfig(isOwnGb) : null;
		const copperCfg = !isGold ? (isOwnGb ? getOwnCopperModeConfig() : getGuildCopperModeConfig()) : null;
		const useTable = Boolean(isGold ? goldCfg?.useTable : copperCfg?.useTable);
		const myPersonalPct = isGold
			? Math.max(0, Math.round((getMyGoldMultWithFallback() - 1) * 10000) / 100)
			: (getMyBoostPct('copper') || 100);
		const fallbackMult = isGold ? goldCfg.activeMult : copperCfg.activeMult;
		const tolMult = isGold
			? (isOwnGb ? goldCfg.tolMult : (isAllyGb ? (goldCfg.mode === '1.5' ? 1.5 : (goldCfg.mode === '1.2' ? 1.2 : 1.1)) : goldCfg.tolMult))
			: (isOwnGb ? copperCfg.tolMult : (isAllyGb ? 1.9 : 1.99));
		const ownerName = playerMeta.get(ownerId)?.name || FH.Players?.Dict?.[ownerId]?.PlayerName || `Hr\u00e1\u010d #${ownerId}`;

		if (maxLevel > 0 && curLevel >= maxLevel) {
			return { boxMode, rel, lockedLevel: true, ownerId, ownerName, isGold, goldCfg, copperCfg, useOwnTable: useTable, targetMult: fallbackMult, tolMult };
		}

		const totalFP = parseInt(entity.state?.forge_points_for_level_up, 10) || 0;
		if (totalFP <= 0) return null;

		let investedSum = 0;
		let selfContribution = 0;
		let selfOrderPos = Infinity;
		const extInvestors = [];
		const otherInvestors = [];
		const baseRewardsByPlace = {};
		const hasAnyRewardByPlace = {};

		for (let idx = 0; idx < rankings.length; idx++) {
			const entry = rankings[idx];
			if (!entry) continue;
			const fp = parseInt(entry.forge_points, 10) || 0;
			investedSum += fp;

			const rankNum = (entry.rank !== undefined && entry.rank !== null) ? parseInt(entry.rank, 10) : null;
			if (rankNum !== null && rankNum >= 1 && rankNum <= slotsCount && entry.reward) {
				const spAmt = parseInt(entry.reward.strategy_point_amount, 10);
				baseRewardsByPlace[rankNum] = Number.isNaN(spAmt) ? 0 : roundFpVal(spAmt);
				const meds = parseInt(entry.reward.resources?.medals, 10) || 0;
				const hasBp = Array.isArray(entry.reward.blueprintRewards) && entry.reward.blueprintRewards.length > 0;
				if (baseRewardsByPlace[rankNum] > 0 || meds > 0 || hasBp) hasAnyRewardByPlace[rankNum] = true;
			}

			const pid = entry.player?.player_id !== undefined ? parseInt(entry.player.player_id, 10) : null;
			const isSelfEntry = Boolean(entry.player?.is_self || (pid !== null && pid === FH.Player?.ID));
			const isOwnerEntry = (pid !== null && pid === ownerId);
			const isDeletedEntry = (rankNum === null || rankNum < 0) && !isOwnerEntry && !isSelfEntry;
			if (isOwnerEntry || isDeletedEntry) continue;

			if (fp > 0) extInvestors.push({ fp, orderPos: idx, playerId: pid, isSelf: isSelfEntry });
			if (isSelfEntry) {
				selfContribution += fp;
				if (fp > 0 && idx < selfOrderPos) selfOrderPos = idx;
				continue;
			}
			if (fp > 0) otherInvestors.push({ fp, orderPos: idx, playerId: pid });
		}

		const fallbackRewards = getBaseRewardsForLevel(entity.cityentity_id, curLevel, totalFP, isGold, slotsCount);
		for (let p = 1; p <= slotsCount; p++) {
			if (baseRewardsByPlace[p] === undefined) baseRewardsByPlace[p] = fallbackRewards[p - 1] || 0;
		}

		const gbKey = `${entity.id}_${curLevel}`;
		const isManualTableOverride = manualTableOverrideGbKey === gbKey;
		const tableSlots = useTable ? readOwnPartTableSlots(gbKey, slotsCount, baseRewardsByPlace, fallbackMult) : null;
		const guildThreadRate = (boxMode === 'guild' && useTable && !isManualTableOverride)
			? peekGuildThreadRateForGb(ownerId, ownerName, entity, curLevel, isGold, slotsCount)
			: null;
		const activeSlots = [];
		const targetFp = {};
		const minAcceptFp = {};
		const slotPctMap = {};
		let shownMult = fallbackMult;

		for (let p = 1; p <= slotsCount; p++) {
			const bFp = baseRewardsByPlace[p] || 0;
			if (!(bFp > 0 || hasAnyRewardByPlace[p])) {
				targetFp[p] = 0; minAcceptFp[p] = 0; continue;
			}
			if (isOwnGb) {
				if (tableSlots && tableSlots[p]) {
					targetFp[p] = bFp > 0 ? tableSlots[p].depositFp : 1;
					slotPctMap[p] = tableSlots[p].pct;
					minAcceptFp[p] = tolMult !== null
						? (bFp > 0 ? Math.min(targetFp[p], roundFpVal(bFp * tolMult)) : 1)
						: targetFp[p];
				} else {
					targetFp[p] = bFp > 0 ? roundFpVal(bFp * fallbackMult) : 1;
					minAcceptFp[p] = (bFp > 0 && tolMult !== null) ? Math.min(targetFp[p], roundFpVal(bFp * tolMult)) : targetFp[p];
					slotPctMap[p] = Math.round((fallbackMult - 1) * 10000) / 100;
				}
				activeSlots.push(p);
			} else {
				const defaultCopperTol = isAllyGb ? 90 : 99;
				const defaultGoldTol = isAllyGb ? 10 : 20;
				let myPct;
				let tolPct;
				if (tableSlots && tableSlots[p]) {
					const useThreadPct = Boolean(guildThreadRate && typeof guildThreadRate.pct === 'number');
					const tPct = useThreadPct ? guildThreadRate.pct : tableSlots[p].pct;
					myPct = isManualTableOverride ? tPct : Math.max(tPct, myPersonalPct);
					tolPct = isGold
						? ((useThreadPct && tPct >= 49) ? tPct : Math.min(defaultGoldTol, tPct))
						: Math.min(defaultCopperTol, tPct);
				} else {
					myPct = Math.round((fallbackMult - 1) * 10000) / 100;
					tolPct = Math.round((tolMult - 1) * 10000) / 100;
				}
				if (activeSlots.length === 0) shownMult = 1 + (myPct / 100);
				slotPctMap[p] = myPct;
				const fullVal = bFp > 0 ? Math.max(1, roundFpVal(bFp * (1 + (myPct / 100)))) : 1;
				const tolVal = bFp > 0 ? Math.max(1, roundFpVal(bFp * (1 + (tolPct / 100)))) : 1;
				targetFp[p] = fullVal;
				minAcceptFp[p] = Math.min(fullVal, tolVal);
				activeSlots.push(p);
			}
		}

		extInvestors.sort((a, b) => (b.fp - a.fp) || (a.orderPos - b.orderPos));
		otherInvestors.sort((a, b) => (b.fp - a.fp) || (a.orderPos - b.orderPos));
		const actualRemaining = Math.max(0, totalFP - investedSum);
		const hammerLockedPlaces = getHammerLockedPlacesSet(ownerId, entity.id, curLevel);

		if (isOwnGb) {
			const hammerOpts = readHammerOwnOptions(slotsCount);
			return computeOwnGbInsuranceState(activeSlots, extInvestors, targetFp, minAcceptFp, slotPctMap, actualRemaining, isGold, goldCfg, copperCfg, useTable, fallbackMult, tolMult, baseRewardsByPlace, hammerLockedPlaces, hammerOpts);
		}
		return computeGuildOrAllyState({
			boxMode, rel, ownerId, ownerName, entity, curLevel, isGold, slotsCount, goldCfg, copperCfg,
			shownMult, tolMult, activeSlots, baseRewardsByPlace, targetFp, minAcceptFp,
			investedSum, totalFP, actualRemaining, selfContribution, selfOrderPos, extInvestors, otherInvestors,
			hammerLockedPlaces
		});
	}


	function buildNahozPillsHtml(slotsArr, useOwnTable) {
		if (!Array.isArray(slotsArr) || slotsArr.length === 0) return '';
		const shown = slotsArr.slice(0, 3);
		const pills = shown.map(s => {
			const pctInfo = (useOwnTable && slotsArr.length === 1 && s.pct !== undefined) ? ` (${formatPctCz(s.pct)}%)` : '';
			const warnMark = s.levelsGb ? ' \u26A0\uFE0F' : '';
			if (s.deposit <= 0) return `<span class="pm-own-pos-lbl">P${s.place}: 0</span>`;
			return `<span class="pm-own-pos-lbl">P${s.place}${pctInfo}:</span>` +
				`<strong class="pm-own-nahoz-btn" data-copy-only="${s.deposit}" title="Kliknut\u00edm pouze zkop\u00edruje\u0161 n\u00e1hoz P${s.place} (${FH.HTML.Format(s.deposit)} BV) do schr\u00e1nky \u2014 bez veps\u00e1n\u00ed do tv\u00e9 budovy">${FH.HTML.Format(s.deposit)}${warnMark}</strong>`;
		});
		if (slotsArr.length > 3) pills.push(`<span class="pm-own-pos-lbl">+${slotsArr.length - 3}</span>`);
		return pills.join(' ');
	}

	function buildOwnGbBoxHtml(d) {
		const multBadge = d.isGold ? buildGoldSwitchHtml(d.goldCfg) : buildOwnCopperSwitchHtml(d.copperCfg);
		const topBar = `<div class="pm-own-top"><span class="pm-own-title">\uD83D\uDEE1\uFE0F Poji\u0161t\u011bn\u00ed</span>${multBadge}</div>`;

		if (d.lockedLevel) {
			return `<div id="pm-own-box">${topBar}<div class="pm-own-main"><span class="pm-own-action-lbl">\uD83D\uDD12 \u00darove\u0148 zat\u00edm nen\u00ed odem\u010den\u00e1</span></div></div>`;
		}
		if (d.phase === 'DONE') {
			return `<div id="pm-own-box">${topBar}<div class="pm-own-main"><span class="pm-own-status ok">\u2705 \u00darove\u0148 dokon\u010dena</span></div></div>`;
		}

		let leftHtml = '';
		let actionLabel = '';
		let btnTitle = '';
		let waitBtnCls = '';

		if (d.phase === 'SECURE_NOW') {
			leftHtml = buildNahozPillsHtml(d.securedNowSlots, d.useOwnTable);
			actionLabel = d.hasPreLock ? `Dojistit + ${d.secureRangeLabel}:` : `Pojistit ${d.secureRangeLabel}:`;
			btnTitle = `Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 p\u0159esn\u00e9 poji\u0161t\u00ed hned te\u010f pro ${d.secureRangeLabel} (${FH.HTML.Format(d.copyFp)} BV)`;
		} else if (d.phase === 'TIGHT_LEVEL') {
			const maxPill = d.maxNoClose > 0
				? ` <span class="pm-own-pos-lbl">max bez zav\u0159en\u00ed:</span> <strong class="pm-own-nahoz-btn" data-copy-only="${d.maxNoClose}" title="Maxim\u00e1ln\u00ed vklad na P${d.waitingPlace} bez zav\u0159en\u00ed \u00farovn\u011b (${FH.HTML.Format(d.maxNoClose)} BV)">${FH.HTML.Format(d.maxNoClose)}</strong>`
				: '';
			leftHtml = `<span class="pm-own-status wait">\u26A0\uFE0F P${d.waitingPlace} pln\u00fd (${FH.HTML.Format(d.fullWant)}) zav\u0159e VB</span>${maxPill}`;
			actionLabel = `Doplatit:`;
			btnTitle = `Zb\u00fdv\u00e1 ${FH.HTML.Format(d.copyFp)} BV do konce \u00farovn\u011b (pln\u00fd n\u00e1hoz P${d.waitingPlace} = ${FH.HTML.Format(d.fullWant)} BV se nevejde bez zav\u0159en\u00ed)`;
		} else if (d.phase === 'SECURED_NEXT_POS') {
			leftHtml = `<span class="pm-own-status ok">\u2705 ${d.securedRangeLabel}</span> ` + buildNahozPillsHtml(d.waitingSlots, false);
			actionLabel = `\u23F3 Po ${d.securedRangeLabel} \u2192 P${d.nextPlace}:`;
			btnTitle = `POZOR: ${d.securedRangeLabel} u\u017e je poji\u0161t\u011bno \u2014 tuto \u010d\u00e1stku (${FH.HTML.Format(d.copyFp)} BV pro P${d.nextPlace}) vkl\u00e1dej A\u017d PO obsazen\u00ed ${d.securedRangeLabel}, jinak odhal\u00ed\u0161 ${d.securedRangeLabel} na podhoz!`;
			waitBtnCls = ' pm-wait-copy-btn';
		} else if (d.phase === 'SECURED_FINISH') {
			leftHtml = `<span class="pm-own-status ok">\u2705 ${d.securedRangeLabel}</span> ` + buildNahozPillsHtml(d.waitingSlots, false);
			actionLabel = d.exactAfterWait ? `\u23F3 Po ${d.securedRangeLabel} doplatit:` : `\u23F3 Po ${d.securedRangeLabel}:`;
			btnTitle = `POZOR: Doplatek \u00farovn\u011b (${FH.HTML.Format(d.copyFp)} BV) vkl\u00e1dej A\u017d PO obsazen\u00ed ${d.securedRangeLabel}!`;
			waitBtnCls = ' pm-wait-copy-btn';
		} else {
			leftHtml = `<span class="pm-own-status ok">\u2705 V\u0161e obsazeno</span>`;
			actionLabel = `Doplatit:`;
			btnTitle = `Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 p\u0159esn\u00fd doplatek \u00farovn\u011b (${FH.HTML.Format(d.copyFp)} BV)`;
		}

		return `<div id="pm-own-box">${topBar}<div class="pm-own-main"><div class="pm-own-left">${leftHtml}</div>` +
			`<div class="pm-own-right"><span class="pm-own-action-lbl">${actionLabel}</span>` +
			`<strong class="pm-big-copy-btn copy-fp clickable${waitBtnCls}" data-copy="${d.copyFp}" title="${btnTitle}">${FH.HTML.Format(d.copyFp)}</strong></div></div></div>`;
	}

	function formatGuildSecBadge(sec) {
		if (!sec) return '-';
		if (sec.status === 'BLOCKED_CLOSE') {
			return `<span class="pm-sec-badge blocked">\u26D4 Nelze (zav\u0159e VB)</span>`;
		}
		if (sec.status === 'BLOCKED_OVERTAKE') {
			const hp = sec.higherPlace ? ` P${sec.higherPlace}` : '';
			return `<span class="pm-sec-badge blocked">\u26D4 P\u0159esko\u010d\u00ed${hp}</span>`;
		}
		if (sec.status === 'LEVELS_GB') {
			const extra = sec.exceedsRemaining ? ` (max ${FH.HTML.Format(sec.maxPossibleTopUp)})` : '';
			return `<span class="pm-sec-badge blocked">\u26D4 Zav\u0159elo by VB${extra}</span>`;
		}
		if (sec.status === 'SECURED') return `<span class="pm-sec-badge safe">\u2705 Ji\u0161t\u011bno</span>`;
		const miss = sec.missingFp ? ` (+${FH.HTML.Format(sec.missingFp)})` : '';
		return `<span class="pm-sec-badge unsafe">\u274C Nepoji\u0161t\u011bno${miss}</span>`;
	}

	function buildGuildChatBarHtml(gc) {
		if (!gc) return '';
		const parts = [`<span class="pm-chat-thread" title="${FH.HTML.escapeHtml(gc.threadFullTitle || gc.threadTitle)}">\uD83D\uDCAC ${FH.HTML.escapeHtml(gc.threadTitle)}</span>`];
		if (gc.matchedGb) {
			if (gc.batchSize > 1) {
				parts.push(`<span class="pm-chat-pill batch" title="Majitel vlo\u017eil ${gc.batchSize} budov najednou (${gc.batchPos}. budova shora)">\uD83D\uDCE6 D\u00e1vka ${gc.batchPos}/${gc.batchSize}</span>`);
			}
			if (gc.hasExplicitOffer && gc.offerLabel) {
				parts.push(`<span class="pm-chat-pill offer">Vyps\u00e1no: ${FH.HTML.escapeHtml(gc.offerLabel)}</span>`);
			} else {
				parts.push(`<span class="pm-chat-pill muted">V chatu</span>`);
			}
			if (Array.isArray(gc.myClaimedPlaces) && gc.myClaimedPlaces.length > 0) {
				const myLbl = FH.HTML.escapeHtml(gc.myPlayerName || 'Ty');
				parts.push(`<span class="pm-chat-pill mine">\uD83C\uDFAF ${myLbl}: ${gc.myClaimedPlaces.map(p => 'P' + p).join(', ')}</span>`);
			}
			if (Array.isArray(gc.pendingOtherList) && gc.pendingOtherList.length > 0) {
				for (const item of gc.pendingOtherList.slice(0, 3)) {
					parts.push(`<span class="pm-chat-pill warn" title="Zapsal pozici v cechovn\u00edm chatu, ale zat\u00edm nem\u00e1 vlo\u017een\u00fd pln\u00fd n\u00e1hoz">\u26A0\uFE0F P${item.place}: ${FH.HTML.escapeHtml(item.playerName)}</span>`);
				}
			}
		} else if (gc.threadRate) {
			parts.push(`<span class="pm-chat-pill muted">Sazba vl\u00e1kna: ${formatMultCz(gc.threadRate.mult)}&times;</span>`);
		}
		return `<div class="pm-guild-chat-bar">${parts.join('')}</div>`;
	}

	function buildGuildOverfundBarHtml(d) {
		if (!d || d.boxMode !== 'guild' || (!d.isOverfunded && !d.reduceEnabled)) return '';
		const gbKeyAttr = FH.HTML.escapeHtml(d.gbIdentityKey || '');
		if (d.reduceEnabled) {
			const missNote = d.overfundedMissingFp > 0
				? ` <small>(chyb\u011blo ${FH.HTML.Format(d.overfundedMissingFp)} BV pro pln\u00e9)</small>`
				: ' <small>(p\u0159ehozen\u00e1 VB)</small>';
			return `<div class="pm-overfund-bar active"><span class="pm-overfund-txt">\uD83D\uDCC9 Kr\u00e1cen\u00fd n\u00e1hoz zapnut${missNote}</span>` +
				`<button type="button" class="pm-overfund-btn active" data-gb-key="${gbKeyAttr}" title="Vr\u00e1tit tabulku zp\u011bt na standardn\u00ed pln\u00fd cechovn\u00ed n\u00e1hoz">\uD83D\uDD04 Zp\u011bt na pln\u00fd n\u00e1hoz</button></div>`;
		}
		let detailTxt = '';
		if (d.fullWouldCloseSlot) {
			const missPart = d.overfundedMissingFp > 0 ? ` \u00B7 chyb\u00ed ${FH.HTML.Format(d.overfundedMissingFp)} BV` : '';
			detailTxt = ` <small>(pln\u00fd P${d.fullWouldCloseSlot} zav\u0159e VB${missPart})</small>`;
		} else if (d.overfundedMissingFp > 0) {
			detailTxt = ` <small>(chyb\u00ed ${FH.HTML.Format(d.overfundedMissingFp)} BV pro pln\u00e9 pozice)</small>`;
		} else if (d.overtakeHigherSlot) {
			detailTxt = ` <small>(pln\u00fd P${d.overtakeHigherSlot} p\u0159esko\u010d\u00ed vy\u0161\u0161\u00ed pozici)</small>`;
		}
		return `<div class="pm-overfund-bar"><span class="pm-overfund-txt">\u26A0\uFE0F Bacha, p\u0159ehozen\u00e1 VB!${detailTxt}</span>` +
			`<button type="button" class="pm-overfund-btn" data-gb-key="${gbKeyAttr}" title="Spo\u010d\u00edtat bezpe\u010dn\u00fd kr\u00e1cen\u00fd n\u00e1hoz tak, aby se pozice ve\u0161ly a VB se nezav\u0159ela">\uD83D\uDCC9 Spo\u010d\u00edtat kr\u00e1cen\u00fd n\u00e1hoz</button></div>`;
	}

	function buildGuildGbBoxHtml(d) {
		const isAlly = d.boxMode === 'ally';
		const boxCls = isAlly ? ' class="pm-ally-box"' : '';
		const titleTxt = isAlly ? '\u2B50 Pln\u00fd n\u00e1hoz' : '\uD83D\uDEE1\uFE0F Cechovn\u00ed n\u00e1hoz';
		const badgeCls = isAlly ? 'pm-rel-badge fav' : 'pm-rel-badge';
		const badgeTxt = isAlly ? FH.HTML.escapeHtml(d.rel?.relationLabel || '\u2605 Mimo cech') : 'Cech';
		const tierLbl = d.isGold ? '\uD83D\uDFE1' : '\uD83D\uDFE4';
		const multStr = formatMultCz(d.targetMult);
		const rightSwitch = d.isGold ? buildGoldSwitchHtml(d.goldCfg) : buildGuildCopperSwitchHtml(d.copperCfg);
		const guildChat = !isAlly ? (d.guildChat || null) : null;

		if (d.lockedLevel) {
			return `<div id="pm-guild-box"${boxCls}><div class="pm-guild-head"><span><span class="pm-guild-title">${titleTxt}</span> <span class="${badgeCls}">${badgeTxt}</span></span><span style="font-size:13px;font-weight:700;">\uD83D\uDD12 \u00darove\u0148 zat\u00edm nen\u00ed odem\u010den\u00e1</span></div></div>`;
		}

		const out = [`<div id="pm-guild-box"${boxCls}><div class="pm-guild-head"><span><span class="pm-guild-title">${titleTxt}</span><span class="${badgeCls}">${badgeTxt}</span><span class="pm-snipe-bonus">(${tierLbl} ${multStr}&times;)</span></span>${rightSwitch}</div>`];
		if (guildChat) out.push(buildGuildChatBarHtml(guildChat));
		if (!isAlly && (d.isOverfunded || d.reduceEnabled)) out.push(buildGuildOverfundBarHtml(d));
		if (d.rows.length === 0) {
			out.push(`<div class="pm-snipe-empty">V\u0161echny odm\u011bnov\u00e9 pozice jsou u\u017e obsazen\u00e9.</div></div>`);
			return out.join('');
		}

		const myNameEsc = FH.HTML.escapeHtml(guildChat?.myPlayerName || FH.Player?.Name || 'Ty');
		out.push(`<table class="foe-table pm-guild-table"><thead><tr><th>#</th><th class="text-center">N\u00e1hoz (${multStr}&times;)</th><th class="text-center">Z\u00e1klad</th><th class="text-center">Ji\u0161t\u011bn\u00ed</th></tr></thead><tbody>`);
		for (const row of d.rows) {
			const badgeHtml = formatGuildSecBadge(row.sec);
			const chatSlot = (guildChat && guildChat.matchedGb) ? (guildChat.slots?.[row.place] || null) : null;
			const otherNames = (chatSlot && chatSlot.otherClaims.length > 0)
				? chatSlot.otherClaims.map(c => c.partialFp > 0 ? `${FH.HTML.escapeHtml(c.playerName)} (${FH.HTML.Format(c.partialFp)})` : FH.HTML.escapeHtml(c.playerName)).join(', ')
				: '';
			const otherNamesRaw = (chatSlot && chatSlot.otherClaims.length > 0)
				? chatSlot.otherClaims.map(c => c.playerName).join(', ')
				: '';
			const mineTakesPriority = Boolean(chatSlot?.isMine && (!otherNames || chatSlot?.sharedBatchOk));
			const hasHardOtherConflict = Boolean(otherNames && !mineTakesPriority);
			let chatNoteHtml = '';
			if (mineTakesPriority) {
				const sharedNote = otherNames ? ` <small style="color:#cbd5e1;font-weight:600;">(v d\u00e1vce i ${otherNames})</small>` : '';
				chatNoteHtml = `<span class="pm-chat-note mine">\uD83C\uDFAF V chatu: ${myNameEsc}${sharedNote}</span>`;
			} else if (otherNames) {
				const alsoMine = chatSlot?.isMine ? ` (i ${myNameEsc})` : '';
				chatNoteHtml = `<span class="pm-chat-note warn">\u26A0\uFE0F V chatu: ${otherNames}${alsoMine}</span>`;
			} else if (chatSlot?.isUnoffered) {
				chatNoteHtml = `<span class="pm-chat-note unoffered">\uD83D\uDD12 Nevyps\u00e1no${guildChat.offerLabel ? ' (' + FH.HTML.escapeHtml(guildChat.offerLabel) + ')' : ''}</span>`;
			}

			if (row.rowType === 'SELF_HELD') {
				out.push(`<tr class="bg-blue"><td class="pm-place-cell">\uD83D\uDCCD P${row.place}</td><td class="text-center"><b>Dr\u017e\u00ed\u0161 (${FH.HTML.Format(row.selfContribution)})</b>${chatNoteHtml}</td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			} else if (row.rowType === 'LOWER_FREE') {
				const freeLbl = row.blockedClose
					? `pln\u00fd ${FH.HTML.Format(row.fullTarget)} zav\u0159e VB`
					: (row.blockedOvertake ? `pln\u00fd ${FH.HTML.Format(row.fullTarget)} &gt; P${row.blockedHigherPlace}` : `voln\u00e1 (${FH.HTML.Format(row.effTarget)})`);
				const trCls = hasHardOtherConflict ? 'text-grey pm-row-chat-taken' : (chatSlot?.isUnoffered ? 'text-grey pm-row-chat-unoffered' : 'text-grey');
				out.push(`<tr class="${trCls}"><td class="pm-place-cell">P${row.place}</td><td class="text-center"><small>${freeLbl}</small>${chatNoteHtml}</td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			} else if (row.rowType === 'BLOCKED_OVERTAKE') {
				const trCls = chatSlot?.isUnoffered ? 'text-grey pm-row-chat-unoffered' : 'text-grey';
				out.push(`<tr class="${trCls}"><td class="pm-place-cell">P${row.place}</td><td class="text-center"><small>pln\u00fd ${FH.HTML.Format(row.fullTarget)} &gt; P${row.blockedHigherPlace} (${FH.HTML.Format(row.blockedHigherFp)})</small>${chatNoteHtml}</td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			} else if (row.rowType === 'BLOCKED_CLOSE') {
				const trCls = chatSlot?.isUnoffered ? 'text-grey pm-row-chat-unoffered' : 'text-grey';
				out.push(`<tr class="${trCls}"><td class="pm-place-cell">P${row.place}</td><td class="text-center"><small>pln\u00fd ${FH.HTML.Format(row.fullTarget)} (zb\u00fdv\u00e1 ${FH.HTML.Format(row.actualRemaining)})</small>${chatNoteHtml}</td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			} else {
				let rowCls = row.isSelfPartial ? 'bg-blue' : (row.sec.status === 'SECURED' ? 'bg-green' : '');
				let btnExtraCls = '';
				if (hasHardOtherConflict) {
					rowCls = 'pm-row-chat-taken';
					btnExtraCls = ' chat-warn';
				} else if (mineTakesPriority) {
					rowCls = row.isSelfPartial ? 'bg-blue pm-row-chat-mine' : 'pm-row-chat-mine';
				} else if (chatSlot?.isUnoffered) {
					rowCls = (rowCls ? rowCls + ' ' : '') + 'pm-row-chat-unoffered';
					btnExtraCls = ' chat-unoffered';
				}
				const btnLabel = row.selfContribution > 0
					? `+${FH.HTML.Format(row.topUp)} <small style="font-size:12.5px;font-weight:600;">(=${FH.HTML.Format(row.effTarget)})</small>`
					: `${FH.HTML.Format(row.topUp)}`;
				const redNote = row.reduced ? `<span class="pm-reduced-note">kr\u00e1ceno z ${FH.HTML.Format(row.fullTarget)} (p\u0159ehozeno)</span>` : '';
				let tTip = row.reduced
					? `P\u0159ehozen\u00e1 VB: kr\u00e1ceno z ${FH.HTML.Format(row.fullTarget)} na poji\u0161t\u011bn\u00fdch ${FH.HTML.Format(row.effTarget)} BV (nech\u00e1v\u00e1 m\u00edsto pro ni\u017e\u0161\u00ed pozice a min. 1 BV v budov\u011b)`
					: `Kliknut\u00edm zkop\u00edruje\u0161 / vlo\u017e\u00ed\u0161 n\u00e1hoz (${FH.HTML.Format(row.topUp)} BV)`;
				if (hasHardOtherConflict && otherNamesRaw) {
					tTip = `POZOR: Pozici P${row.place} si v cechovn\u00edm chatu u\u017e zapsal ${FH.HTML.escapeHtml(otherNamesRaw)}! (${tTip})`;
				} else if (chatSlot?.isUnoffered) {
					tTip = `POZOR: Majitel v chatu vypsal jen ${FH.HTML.escapeHtml(guildChat.offerLabel || 'jin\u00e9 pozice')} \u2014 P${row.place} nebyla vyps\u00e1na! (${tTip})`;
				}
				out.push(`<tr class="${rowCls}"><td class="pm-place-cell">${row.isSelfPartial ? '\uD83D\uDCCD ' : ''}P${row.place}</td><td class="text-center"><strong class="pm-guild-copy copy-fp clickable${btnExtraCls}" data-copy="${row.topUp}" title="${tTip}">${btnLabel}</strong>${redNote}${chatNoteHtml}</td><td class="text-center">${FH.HTML.Format(row.baseFp)}</td><td class="text-center">${badgeHtml}</td></tr>`);
			}
		}
		out.push(`</tbody></table></div>`);
		return out.join('');
	}

	function switchActiveGbToTableMode(markManualOverride) {
		const gb = FH.Main?.CurrentGB;
		const ent = gb?.Entity;
		if (!ent) return;
		if (markManualOverride) manualTableOverrideGbKey = `${ent.id}_${ent.level}`;
		const ownerId = parseInt(ent.player_id, 10);
		if (!ownerId) return;
		const isOwn = Boolean(FH.Player?.ID && ownerId === parseInt(FH.Player.ID, 10));
		const isGold = isGoldTierForLevel(ent.cityentity_id, parseInt(ent.level, 10) || 0, gb.Tier || ent.tier, true, gb.Rankings);
		if (isOwn) {
			FH.Storage.setItem(isGold ? STORAGE_OWN_GOLD_MODE_KEY : STORAGE_OWN_COPPER_MODE_KEY, 'table');
		} else {
			const rel = evaluateOwnerRelation(ownerId);
			if (rel.reason === 'guild' || rel.reason === 'guild_cached' || (rel.allowed && rel.isFavorite)) {
				FH.Storage.setItem(isGold ? STORAGE_GOLD_MODE_KEY : STORAGE_GUILD_COPPER_MODE_KEY, 'table');
			}
		}
	}

	function refreshActiveBoxInPlace() {
		const $body = $('#OwnPartBoxBody');
		if ($body.length === 0) return;
		const ownOrGuild = computeOwnOrGuildData();
		if (!ownOrGuild) return;
		injectStyles();
		if (ownOrGuild.boxMode === 'own') {
			const html = buildOwnGbBoxHtml(ownOrGuild);
			const $ex = $body.find('#pm-own-box');
			if ($ex.length > 0) $ex.replaceWith(html);
			else renderIntoOwnPartBox();
		} else {
			const html = buildGuildGbBoxHtml(ownOrGuild);
			const $ex = $body.find('#pm-guild-box');
			if ($ex.length > 0) $ex.replaceWith(html);
			else renderIntoOwnPartBox();
		}
	}

	function scheduleActiveBoxRefresh(delayMs) {
		if (ownTableSyncTimer) clearTimeout(ownTableSyncTimer);
		ownTableSyncTimer = setTimeout(() => { ownTableSyncTimer = null; refreshActiveBoxInPlace(); }, delayMs || 35);
	}

	function renderIntoOwnPartBox() {
		const $body = $('#OwnPartBoxBody');
		if ($body.length === 0) return;
		$body.find('#pm-snipe-box, #pm-own-box, #pm-guild-box').remove();

		let html = '';
		const ownOrGuild = computeOwnOrGuildData();
		if (ownOrGuild) {
			closeOverviewWindowIfOpen();
			injectStyles();
			html = ownOrGuild.boxMode === 'own' ? buildOwnGbBoxHtml(ownOrGuild) : buildGuildGbBoxHtml(ownOrGuild);
		} else {
			const snipe = computeSnipeData(true);
			if (!snipe) return;
			injectStyles();
			html = buildSnipeBoxHtml(snipe);
		}

		const $ownPartTable = $body.find('#OwnPartTable');
		if ($ownPartTable.length > 0) { $ownPartTable.before(html); return; }
		const $calcTable = $body.find('#costTableFordern');
		if ($calcTable.length > 0) { $calcTable.before(html); return; }
		$body.prepend(html);
	}


	function hookCalculators() {
		if (typeof Parts !== 'undefined' && typeof Parts.CalcBody === 'function' && !Parts.CalcBody.__pmWrapped) {
			const origCalcBody = Parts.CalcBody;
			const wrappedCalcBody = async function (...args) {
				const res = await origCalcBody.apply(this, args);
				try {
					const curEnt = FH.Main?.CurrentGB?.Entity;
					if (curEnt) $('#OwnPartBoxBody #OwnPartTable').attr('data-pm-gb-key', `${curEnt.id}_${curEnt.level}`);
					renderIntoOwnPartBox();
				} catch (err) { console.error('[PM-Podhozy] Chyba pri vykresleni v Parts:', err); }
				return res;
			};
			wrappedCalcBody.__pmWrapped = true;
			Parts.CalcBody = wrappedCalcBody;
		}

		if (typeof Calculator !== 'undefined' && typeof Calculator.BuildTable === 'function' && !Calculator.BuildTable.__pmWrapped) {
			const origBuildTable = Calculator.BuildTable;
			const wrappedBuildTable = function (...args) {
				const res = origBuildTable.apply(this, args);
				try { renderIntoOwnPartBox(); } catch (err) { console.error('[PM-Podhozy] Chyba pri vykresleni v Calculator:', err); }
				return res;
			};
			wrappedBuildTable.__pmWrapped = true;
			Calculator.BuildTable = wrappedBuildTable;
		}

		$(document).off('click.pmFavStar').on('click.pmFavStar', '#OwnPartBox .set-favorite', function () {
			const favPid = parseInt($(this).data('player-id') || FH.Main?.CurrentGB?.Entity?.player_id, 10) || 0;
			setTimeout(() => {
				if (favPid && isFavoritePlayer(favPid)) {
					if (lastOverviewState && lastOverviewState.playerId === favPid) lastOverviewState = null;
					closeOverviewWindowIfOpen();
				}
				if ($('#OwnPartBoxBody').length > 0) renderIntoOwnPartBox();
				if ($('#pmSnipeOverviewBox').length > 0) renderOverviewBoxContent(false);
			}, 45);
		});

		$(document).off('click.pmPodhozy').on('click.pmPodhozy', '#OwnPartBox .pm-snipe-toggle-all', function (e) {
			e.preventDefault(); e.stopPropagation();
			const cur = FH.Storage.getItem(STORAGE_SHOW_ALL_KEY) === 'true';
			FH.Storage.setItem(STORAGE_SHOW_ALL_KEY, cur ? 'false' : 'true');
			renderIntoOwnPartBox();
		});

		$(document).off('click.pmOverfundToggle').on('click.pmOverfundToggle', '#OwnPartBox .pm-overfund-btn', function (e) {
			e.preventDefault(); e.stopPropagation();
			const gbKey = String($(this).attr('data-gb-key') || '');
			if (!gbKey) return;
			guildReduceEnabledGbKey = (guildReduceEnabledGbKey === gbKey) ? '' : gbKey;
			refreshActiveBoxInPlace();
		});

		$(document).off('click.pmOwnNahozCopy').on('click.pmOwnNahozCopy', '#OwnPartBox .pm-own-nahoz-btn', function (e) {
			e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
			const $btn = $(this);
			const val = $btn.attr('data-copy-only');
			if (!val) return;
			copyFpToClipboard(val);
			$btn.addClass('copied');
			setTimeout(() => $btn.removeClass('copied'), 850);
		});

		$(document).off('click.pmGoldMult').on('click.pmGoldMult', '#OwnPartBox .pm-gold-mult-btn', function (e) {
			e.preventDefault(); e.stopPropagation();
			const mode = String($(this).data('gold-mode') || '');
			const scope = String($(this).data('pm-scope') || '');
			if (mode === 'table') manualTableOverrideGbKey = '';
			if (scope === 'own-gold' && (mode === 'table' || mode === '1.2' || mode === 'mine' || mode === '1.5')) {
				FH.Storage.setItem(STORAGE_OWN_GOLD_MODE_KEY, mode); renderIntoOwnPartBox();
			} else if (scope === 'own-copper' && (mode === 'table' || mode === '1.9' || mode === '1.99' || mode === '2.0')) {
				FH.Storage.setItem(STORAGE_OWN_COPPER_MODE_KEY, mode); renderIntoOwnPartBox();
			} else if (scope === 'guild-copper' && (mode === '2.0' || mode === 'table')) {
				FH.Storage.setItem(STORAGE_GUILD_COPPER_MODE_KEY, mode); renderIntoOwnPartBox();
			} else if (scope === 'guild-gold' && (mode === 'table' || mode === '1.2' || mode === 'mine' || mode === '1.5')) {
				FH.Storage.setItem(STORAGE_GOLD_MODE_KEY, mode); renderIntoOwnPartBox();
			}
		});

		$(document).off('input.pmOwnTbl change.pmOwnTbl keyup.pmOwnTbl').on('input.pmOwnTbl change.pmOwnTbl keyup.pmOwnTbl', '#OwnPartBox #OwnPartTable input, #OwnPartBox #costFactor', function () {
			if (!String(this.className || '').includes('ext-part-input')) switchActiveGbToTableMode(true);
			refreshActiveBoxInPlace();
			scheduleActiveBoxRefresh(50);
		});

		$(document).off('change.pmLockTrust').on('change.pmLockTrust', '#OwnPartBox .lockexistingpayments, #OwnPartBox .trustexistingpayments', function () {
			scheduleActiveBoxRefresh(20);
			setTimeout(refreshActiveBoxInPlace, 90);
		});

		$(document).off('click.pmOwnPresets').on('click.pmOwnPresets', '#OwnPartBox button, #OwnPartBox .btn', function (e) {
			if ($(e.target).closest('#pm-own-box, #pm-guild-box, #pm-snipe-box').length > 0) return;
			const txt = $(this).text().trim();
			if (/^\d+(?:[.,]\d+)?\s*%$/.test(txt)) switchActiveGbToTableMode(true);
			scheduleActiveBoxRefresh(25);
			setTimeout(refreshActiveBoxInPlace, 110);
		});

		$(document).off('click.pmLockPlace').on('click.pmLockPlace', '#OwnPartBox td.lockablePlace, #OwnPartBox td.lockedPlace', function () {
			scheduleActiveBoxRefresh(25);
			setTimeout(refreshActiveBoxInPlace, 90);
		});

		$(document).off('click.pmOtherTips').on('click.pmOtherTips', '#OwnPartBox .pm-other-tips-bar', function (e) {
			e.preventDefault(); e.stopPropagation(); openOrUpdateOverviewWindow();
		});

		$(document).off('click.pmOvCopy').on('click.pmOvCopy', '#pmSnipeOverviewBox .pm-ov-copy-btn', function (e) {
			e.preventDefault(); e.stopPropagation();
			const $btn = $(this);
			const val = $btn.data('copy');
			if (!val) return;
			copyFpToClipboard(val);
			$btn.addClass('copied');
			setTimeout(() => $btn.removeClass('copied'), 900);
		});

		$(document).off('click.pmOvSound').on('click.pmOvSound', '#pmSnipeOverviewBox .pm-ov-sound-btn', function (e) {
			e.preventDefault(); e.stopPropagation();
			const nextOn = !isSnipeSoundEnabled();
			setSnipeSoundEnabled(nextOn);
			$(this).toggleClass('off', !nextOn).text(nextOn ? '\uD83D\uDD14 Zvuk' : '\uD83D\uDD15 Zvuk');
			if (nextOn) playSnipeChime(true);
		});

		$(document).off('click.pmOvCollapse').on('click.pmOvCollapse', '#pmSnipeOverviewBox .pm-ov-collapse', function (e) {
			e.preventDefault(); e.stopPropagation();
			const target = $(this).data('toggle');
			if (target === 'unchanged') showUnchangedIdle = !showUnchangedIdle;
			else if (target === 'otheropen') showOutOfRangeOpen = !showOutOfRangeOpen;
			renderOverviewBoxContent(true);
		});

		$(document).off('input.pmOvFilter change.pmOvFilter').on('input.pmOvFilter change.pmOvFilter', '#pmSnipeOverviewBox #pm-ov-min-fp, #pmSnipeOverviewBox #pm-ov-min-pct', function (e) {
			const rawFpStr = String($('#pm-ov-min-fp').val() ?? '').trim();
			const rawPctStr = String($('#pm-ov-min-pct').val() ?? '').trim().replace(',', '.');
			const isCommit = e.type === 'change';
			if (rawFpStr !== '' || isCommit) {
				let nextFp = parseInt(rawFpStr, 10);
				if (Number.isNaN(nextFp) || nextFp < 0) nextFp = isCommit ? DEFAULT_MIN_PROFIT_FP : 0;
				FH.Storage.setItem(STORAGE_MIN_PROFIT_FP_KEY, String(nextFp));
			}
			if (rawPctStr !== '' || isCommit) {
				let nextPct = parseFloat(rawPctStr);
				if (Number.isNaN(nextPct) || nextPct < 0) nextPct = isCommit ? DEFAULT_MIN_PROFIT_PCT : 0;
				FH.Storage.setItem(STORAGE_MIN_PROFIT_PCT_KEY, String(nextPct));
			}
			if (overviewFilterTimer) clearTimeout(overviewFilterTimer);
			overviewFilterTimer = setTimeout(() => {
				overviewFilterTimer = null;
				if (lastOverviewState) {
					lastOverviewState.evalData = evaluateOverviewRows(lastOverviewState.playerId, lastOverviewState.rawRows);
					renderOverviewBoxContent(true);
				}
				if ($('#OwnPartBox').length > 0) renderIntoOwnPartBox();
			}, isCommit ? 0 : 120);
		});
	}

	if (typeof FH === 'undefined' || !FH || !FH.proxy || !FH.Storage) {
		console.warn('[PM-Podhozy] Forge Hammer (FH) neni pripraven, doplnek se nespustil.');
		globalThis.__PM_PODHOZY_LOADED__ = false;
	} else {
		try { FH.Storage.removeItem?.('PM_Podhozy_ClosedRadar_' + getWorldCode()); } catch (_) {}
		setupNetworkTrackers();
		hookCalculators();

		globalThis.PMPodhozy = {
			render: renderIntoOwnPartBox,
			openOverview: () => openOrUpdateOverviewWindow(),
			closeOverview: closeOverviewWindowIfOpen,
			evaluateOwnerRelation,
			isFavoritePlayer,
			playChime: () => playSnipeChime(true)
		};
	}
})();
