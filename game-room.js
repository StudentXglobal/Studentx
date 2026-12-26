/* =========================================================
   STUDENTX GAME ROOMS  (shared by ludo.html, whot.html, snooker.html)
   Needs: supabase.js loaded first, and games_setup.sql run once.
========================================================= */
(function(){
  "use strict";
  // supabase.js exposes the shared client as STUDENTX_SUPABASE.
  // Keep the legacy alias as a fallback for older pages.
  var sb = window.STUDENTX_SUPABASE || window.supabaseClient;
  if (!sb) {
    console.error("StudentX GameRoom: Supabase client is not initialized. Check supabase.js load order.");
  }
  var GR = window.GameRoom = { me: null, profile: null, current: null, _seen: 0, _chan: null, _poll: null, _cb: null, _chain: Promise.resolve() };

  var AV = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#2a2a38"/><circle cx="50" cy="38" r="20" fill="#888"/><path d="M18 90c4-22 18-32 32-32s28 10 32 32" fill="#888"/></svg>');
  GR.AV = AV;
  function esc(v){ return String(v == null ? "" : v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;"); }
  GR.esc = esc;

  GR.toast = function(msg){
    var old = document.getElementById("gr-toast"); if (old) old.remove();
    var t = document.createElement("div"); t.id = "gr-toast"; t.textContent = msg;
    t.style.cssText = "position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:99999;background:#1f1f2b;color:#fff;padding:11px 18px;border-radius:12px;font:600 12px Poppins,sans-serif;border-left:3px solid #dc2743;max-width:90%;box-shadow:0 6px 20px rgba(0,0,0,.4)";
    document.body.appendChild(t); setTimeout(function(){ if (t.parentNode) t.remove(); }, 3000);
  };
  function errText(e){ return (e && e.message ? e.message : "Something went wrong").replace(/^.*?:\s*/, function(m){ return m.length < 30 ? "" : m; }); }

  /* ---------------- session ---------------- */
  GR.init = async function(){
    var a = await sb.auth.getUser(); GR.me = a.data && a.data.user;
    if (!GR.me) { location.href = "login.html"; return null; }
    var p = await sb.from("profiles").select("id,full_name,username,avatar_url").eq("id", GR.me.id).maybeSingle();
    GR.profile = p.data || { id: GR.me.id };
    return GR.me;
  };
  GR.nameOf = function(p){ return (p && (p.full_name || p.username || p.name)) || "Player"; };
  GR.myIndex = function(room){ room = room || GR.current; return room ? room.players.findIndex(function(p){ return p.id === GR.me.id; }) : -1; };
  GR.recordWin = function(game){
    sb.from("game_scores").insert({ user_id: GR.me.id, game: game + "_win", score: 1 }).then(function(r){ if (r.error) console.warn("score:", r.error.message); });
  };

  /* ---------------- rooms ---------------- */
  GR.create = async function(game, max){
    var r = await sb.rpc("create_game_room", { p_game: game, p_max: max });
    if (r.error) throw r.error; return r.data;
  };
  GR.join = async function(code){
    var r = await sb.rpc("join_game_room", { p_code: String(code || "").trim().toUpperCase() });
    if (r.error) throw r.error; return r.data;
  };
  GR.start = async function(roomId, state){
    var r = await sb.rpc("start_game_room", { p_room: roomId, p_state: state });
    if (r.error) throw r.error; return r.data;
  };
  GR.leave = async function(roomId){ try { await sb.rpc("leave_game_room", { p_room: roomId }); } catch (e) {} };
  GR.listOpen = async function(game){
    var r = await sb.from("game_rooms").select("id,code,game,max_players,players,created_at").eq("game", game).eq("status", "waiting").order("created_at", { ascending: false }).limit(12);
    return r.data || [];
  };

  /* live updates: realtime + a 4s poll as a safety net */
  GR.watch = function(room, cb){
    GR.stop(); GR.current = room; GR._seen = room.version; GR._cb = cb;
    function deliver(r){ if (!r || r.version <= GR._seen) return; GR._seen = r.version; GR.current = r; cb(r); }
    GR._chan = sb.channel("gr-" + room.id + "-" + Date.now())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "game_rooms", filter: "id=eq." + room.id }, function(p){ deliver(p.new); })
      .subscribe();
    GR._poll = setInterval(async function(){
      var r = await sb.from("game_rooms").select("*").eq("id", room.id).maybeSingle();
      if (r.data) deliver(r.data);
    }, 4000);
  };
  GR.stop = function(){
    if (GR._chan) { try { sb.removeChannel(GR._chan); } catch (e) {} GR._chan = null; }
    if (GR._poll) { clearInterval(GR._poll); GR._poll = null; }
  };

  /* save a new state. Calls are queued so two quick pushes (roll, then move) keep the right version */
  GR.push = function(state, opts){
    var p = GR._chain.then(function(){ return doPush(state, opts || {}); });
    GR._chain = p.catch(function(){});
    return p;
  };
  async function doPush(state, opts){
    var room = GR.current;
    var r = await sb.rpc("push_game_state", { p_room: room.id, p_state: state, p_version: room.version, p_status: opts.status || "playing", p_winner: opts.winner || null });
    if (r.error) {
      var f = await sb.from("game_rooms").select("*").eq("id", room.id).maybeSingle();   // resync with the server copy
      if (f.data) { GR.current = f.data; GR._seen = f.data.version; if (GR._cb) GR._cb(f.data); }
      throw r.error;
    }
    GR.current = r.data; GR._seen = r.data.version; return r.data;
  }

  /* ---------------- lobby UI ---------------- */
  function injectStyle(){
    if (document.getElementById("gr-style")) return;
    var s = document.createElement("style"); s.id = "gr-style";
    s.textContent =
      ".gr-box{max-width:460px;margin:0 auto;padding:18px 16px 40px;color:#fff;font-family:Poppins,sans-serif}" +
      ".gr-box h2{font-size:20px;font-weight:800;margin-bottom:4px}.gr-box .sub{font-size:12px;color:rgba(255,255,255,.55);margin-bottom:18px;line-height:1.5}" +
      ".gr-card{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:16px;margin-bottom:14px}" +
      ".gr-card h3{font-size:13px;font-weight:700;margin-bottom:12px}" +
      ".gr-chips{display:flex;gap:8px;margin-bottom:12px}.gr-chip{flex:1;padding:11px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);text-align:center;font-weight:700;font-size:13px;cursor:pointer}" +
      ".gr-chip.on{background:linear-gradient(45deg,#f09433,#dc2743,#bc1888);border-color:transparent}" +
      ".gr-btn{width:100%;padding:13px;border:0;border-radius:12px;font-family:inherit;font-weight:700;font-size:13px;cursor:pointer;color:#fff;background:linear-gradient(45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)}" +
      ".gr-btn.ghost{background:rgba(255,255,255,.09)}.gr-btn:disabled{opacity:.5;cursor:not-allowed}.gr-btn.sm{width:auto;padding:8px 14px;font-size:11px}" +
      ".gr-row{display:flex;gap:10px}.gr-in{flex:1;min-width:0;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#fff;font:700 15px Poppins,sans-serif;letter-spacing:3px;text-transform:uppercase;outline:0}" +
      ".gr-room{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid rgba(255,255,255,.07)}.gr-room:first-child{border-top:0}" +
      ".gr-room img,.gr-pl img{width:38px;height:38px;border-radius:50%;object-fit:cover;background:#2a2a38}.gr-room .t{flex:1;min-width:0;font-size:12.5px;font-weight:600}.gr-room .t small{display:block;color:rgba(255,255,255,.5);font-weight:400;margin-top:2px}" +
      ".gr-code{font-size:34px;font-weight:800;letter-spacing:8px;text-align:center;margin:6px 0 14px;background:linear-gradient(45deg,#f09433,#dc2743,#bc1888);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}" +
      ".gr-pl{display:flex;align-items:center;gap:12px;padding:9px 0;border-top:1px solid rgba(255,255,255,.07)}.gr-pl:first-child{border-top:0}.gr-pl b{font-size:13px;flex:1}.gr-pl em{font-style:normal;font-size:10px;font-weight:700;padding:3px 9px;border-radius:10px;background:rgba(255,255,255,.1)}" +
      ".gr-empty{padding:14px;text-align:center;font-size:12px;color:rgba(255,255,255,.45)}" +
      ".gr-ov{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.65);display:flex;align-items:flex-end;justify-content:center}.gr-sheet{width:100%;max-width:480px;max-height:80vh;overflow-y:auto;background:#14142d;border-radius:20px 20px 0 0;padding:16px 16px 24px;color:#fff;font-family:Poppins,sans-serif}";
    document.head.appendChild(s);
  }

  GR.lobby = function(el, o){
    injectStyle();
    var started = false, room = null, chosenMax = (o.max && o.max[0]) || 2, busy = false;
    var maxList = o.max || [2];

    function box(html){ el.innerHTML = '<div class="gr-box">' + html + '</div>'; }
    function playersHTML(r){
      var h = "";
      r.players.forEach(function(p, i){
        h += '<div class="gr-pl"><img src="' + esc(p.avatar || AV) + '" onerror="this.src=\'' + AV + '\'"><b>' + esc(p.name) + (p.id === GR.me.id ? " (You)" : "") + '</b>' + (p.id === r.host_id ? "<em>HOST</em>" : "") + '</div>';
      });
      for (var i = r.players.length; i < r.max_players; i++) h += '<div class="gr-pl"><img src="' + AV + '" style="opacity:.35"><b style="color:rgba(255,255,255,.4)">Waiting for player…</b></div>';
      return h;
    }

    /* ----- screen 1: create / join ----- */
    async function home(){
      box('<h2>' + esc(o.title) + ' · Online</h2><div class="sub">Play with friends in real time. Create a room and share the code, or join one.</div>' +
        '<div class="gr-card"><h3>Create a room</h3>' +
        (maxList.length > 1 ? '<div class="gr-chips" id="grChips">' + maxList.map(function(n){ return '<div class="gr-chip ' + (n === chosenMax ? "on" : "") + '" data-n="' + n + '">' + n + ' players</div>'; }).join("") + '</div>' : '') +
        '<button class="gr-btn" id="grCreate">Create room</button></div>' +
        '<div class="gr-card"><h3>Join with a code</h3><div class="gr-row"><input class="gr-in" id="grCode" maxlength="6" placeholder="ABC123"><button class="gr-btn sm" id="grJoin" style="width:90px">Join</button></div></div>' +
        '<div class="gr-card"><h3 style="display:flex;justify-content:space-between">Open rooms <span id="grRefresh" style="color:#f9a8b4;cursor:pointer;font-weight:600">Refresh</span></h3><div id="grOpen"><div class="gr-empty">Loading…</div></div></div>' +
        '<button class="gr-btn ghost" id="grBack">Back</button>');

      el.querySelectorAll(".gr-chip").forEach(function(c){ c.onclick = function(){ chosenMax = +c.getAttribute("data-n"); el.querySelectorAll(".gr-chip").forEach(function(x){ x.classList.toggle("on", x === c); }); }; });
      document.getElementById("grCreate").onclick = async function(){
        if (busy) return; busy = true; this.disabled = true;
        try { enter(await GR.create(o.game, chosenMax)); } catch (e) { GR.toast(errText(e)); this.disabled = false; }
        busy = false;
      };
      function joinCode(code){
        return GR.join(code).then(enter).catch(function(e){ GR.toast(errText(e)); });
      }
      document.getElementById("grJoin").onclick = function(){ var c = document.getElementById("grCode").value.trim(); if (c.length < 4) return GR.toast("Enter the room code"); joinCode(c); };
      document.getElementById("grBack").onclick = function(){ if (o.onBack) o.onBack(); };
      document.getElementById("grRefresh").onclick = loadOpen;

      async function loadOpen(){
        var box2 = document.getElementById("grOpen"); if (!box2) return;
        var rows = await GR.listOpen(o.game);
        rows = rows.filter(function(r){ return r.players.length < r.max_players; });
        box2.innerHTML = rows.length ? rows.map(function(r){
          var h = r.players[0] || {};
          return '<div class="gr-room"><img src="' + esc(h.avatar || AV) + '" onerror="this.src=\'' + AV + '\'"><div class="t">' + esc(h.name || "Player") + '<small>' + r.players.length + '/' + r.max_players + ' players</small></div><button class="gr-btn sm" data-c="' + esc(r.code) + '">Join</button></div>';
        }).join("") : '<div class="gr-empty">No open rooms right now. Create one!</div>';
        box2.querySelectorAll("button[data-c]").forEach(function(b){ b.onclick = function(){ joinCode(b.getAttribute("data-c")); }; });
      }
      loadOpen();
    }

    /* ----- screen 2: waiting room ----- */
    function waiting(r){
      var isHost = r.host_id === GR.me.id, enough = r.players.length >= (o.min || 2);
      box('<h2>' + esc(o.title) + ' · Waiting room</h2><div class="sub">Share this code with your friends.</div>' +
        '<div class="gr-card"><div class="gr-code">' + esc(r.code) + '</div>' +
        '<div class="gr-row"><button class="gr-btn ghost" id="grShare">Share link</button><button class="gr-btn ghost" id="grCopy">Copy code</button></div></div>' +
        '<div class="gr-card"><h3>Players (' + r.players.length + '/' + r.max_players + ')</h3>' + playersHTML(r) + '</div>' +
        '<button class="gr-btn ghost" id="grInvite" style="margin-bottom:10px"><i class="fas fa-user-plus"></i> Invite friends</button>' +
        (isHost ? '<button class="gr-btn" id="grStart" ' + (enough ? "" : "disabled") + '>' + (enough ? "Start game" : "Need at least " + (o.min || 2) + " players") + '</button>'
                : '<div class="gr-empty">Waiting for the host to start…</div>') +
        '<button class="gr-btn ghost" id="grLeave" style="margin-top:10px">Leave room</button>');

      var link = location.origin + location.pathname + "?mode=online&room=" + encodeURIComponent(r.code);
      document.getElementById("grShare").onclick = function(){
        if (navigator.share) navigator.share({ title: o.title + " on StudentX", text: "Join my " + o.title + " game! Room code: " + r.code, url: link }).catch(function(){});
        else navigator.clipboard.writeText(link).then(function(){ GR.toast("Link copied"); });
      };
      document.getElementById("grCopy").onclick = function(){ navigator.clipboard.writeText(r.code).then(function(){ GR.toast("Code copied"); }, function(){ GR.toast(r.code); }); };
      document.getElementById("grInvite").onclick = function(){ inviteSheet(r); };
      document.getElementById("grLeave").onclick = async function(){ GR.stop(); await GR.leave(r.id); room = null; home(); };
      var st = document.getElementById("grStart");
      if (st) st.onclick = async function(){
        this.disabled = true;
        try { await GR.start(r.id, o.makeState(r)); } catch (e) { GR.toast(errText(e)); this.disabled = false; }
      };
    }

    /* ----- invite friends (followers + following) ----- */
    async function inviteSheet(r){
      var ov = document.createElement("div"); ov.className = "gr-ov";
      ov.innerHTML = '<div class="gr-sheet"><h3 style="font-size:15px;margin-bottom:12px">Invite friends</h3><div id="grInv" class="gr-empty">Loading…</div></div>';
      ov.addEventListener("click", function(e){ if (e.target === ov) ov.remove(); });
      document.body.appendChild(ov);
      var me = GR.me.id;
      var q = await Promise.all([
        sb.from("followers").select("following_id").eq("follower_id", me),
        sb.from("followers").select("follower_id").eq("following_id", me)
      ]);
      var ids = {}; (q[0].data || []).forEach(function(x){ ids[x.following_id] = 1; }); (q[1].data || []).forEach(function(x){ ids[x.follower_id] = 1; });
      var inRoom = {}; r.players.forEach(function(p){ inRoom[p.id] = 1; });
      var list = Object.keys(ids).filter(function(i){ return i !== me && !inRoom[i]; }).slice(0, 100);
      var holder = ov.querySelector("#grInv");
      if (!list.length) { holder.textContent = "Follow people (or get followers) to invite them."; return; }
      var pr = await sb.from("profiles").select("id,full_name,username,avatar_url").in("id", list);
      holder.className = ""; holder.innerHTML = (pr.data || []).map(function(p){
        return '<div class="gr-room"><img src="' + esc(p.avatar_url || AV) + '" onerror="this.src=\'' + AV + '\'"><div class="t">' + esc(GR.nameOf(p)) + '<small>@' + esc(p.username || "") + '</small></div><button class="gr-btn sm" data-id="' + esc(p.id) + '">Invite</button></div>';
      }).join("");
      holder.querySelectorAll("button[data-id]").forEach(function(b){
        b.onclick = async function(){
          b.disabled = true;
          var res = await sb.from("notifications").insert({ recipient_id: b.getAttribute("data-id"), actor_id: me, type: "system", is_read: false,
            message: GR.nameOf(GR.profile) + " invited you to play " + o.title + ". Open Games → " + o.title + " → Online and join with code " + r.code });
          b.textContent = res.error ? "Failed" : "Invited ✓";
        };
      });
    }

    /* ----- connect a room to the screens ----- */
    function enter(r){
      room = r;
      GR.watch(r, function(next){
        room = next;
        if (next.status === "waiting") { waiting(next); return; }
        if (!started) { started = true; if (o.onStart) o.onStart(next); }
        else if (o.onRoom) o.onRoom(next);
      });
      if (r.status === "waiting") waiting(r);
      else { started = true; if (o.onStart) o.onStart(r); }
    }

    if (o.autoCode) GR.join(o.autoCode).then(enter).catch(function(e){ GR.toast(errText(e)); home(); });
    else home();
  };

  window.addEventListener("pagehide", function(){ GR.stop(); });
})();
