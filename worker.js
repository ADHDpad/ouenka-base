const WORKER_BUILD = "lineup-popular-filtered-20261014-r6-favorites-share-r136-quiz-room-r164-short-share-r240-favorites-r296-quiz-settings-r366-access-20261126-swap-records-20261204-usage-completion-bulk-share-number-history-team-year-musical-keys-buzz-option-20261218-round-hint-20261224";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization"
};
export default {
  async fetch(request, env) {
    // ==========================================
    // CORS
    // ==========================================
    if (request.method === "OPTIONS") {
      return new Response(
        null,
        {
          status: 204,
          headers: CORS_HEADERS
        }
      );
    }
    try {
      const pathname = new URL(request.url).pathname;
      if (pathname === '/lyrics-web-search' && request.method === 'GET') {
        return await searchWebLyrics(new URL(request.url).searchParams, env);
      }
      if (pathname === "/access-counts") return await handleAccessCounts(request, env);
      const method = request.method;
      if (pathname === '/preferences-sync' && method === 'POST') return await handlePreferencesSync(request, env.DB);
      if (pathname === '/npb/roster' && method === 'GET') return await handleNpbRoster(request);
      if (pathname === '/team-editions') return await handleTeamEditions(request, env);
      if (pathname === '/song-feedback') return await handleSongFeedback(request, env);
      if (pathname === "/favorites/sync" && method === "POST") {
        return await handleFavoriteSync(request, env.DB);
      }
      if (pathname === '/lyric-review/auth' && method === 'POST') {
        const secret = env.LYRIC_REVIEW_PASSWORD;
        if (!secret) return creatorPasswordMissing();
        const body = await request.json().catch(() => null);
        if (body?.password !== secret) {
          return json({ok:false,error:'作成者用パスワードが違います。'},403);
        }
        const expiresAt = Date.now() + 8 * 60 * 60 * 1000;
        const payload = expiresAt + '.' + crypto.randomUUID();
        const signature = await crypto.subtle.sign('HMAC', await creatorKey(secret), new TextEncoder().encode(payload));
        return json({ok:true,token:payload + '.' + btoa(String.fromCharCode(...new Uint8Array(signature))),expiresAt});
      }
      const numberHistory = pathname === '/songs/number-history' && ['GET','POST'].includes(method);
      const creatorWrite = numberHistory || method === 'POST' && (pathname === '/songs' || pathname === '/songs/swap-production-numbers' || pathname === '/lyric-review' || pathname === '/songs/usage-years' || pathname === '/songs/keys' || pathname === '/songs/intro')
        || ['PUT', 'DELETE'].includes(method) && /^\/songs\/\d+$/.test(pathname);
      if (creatorWrite) {
        if (!env.LYRIC_REVIEW_PASSWORD) return creatorPasswordMissing();
        if (!await verifyCreator(request, env.LYRIC_REVIEW_PASSWORD)) {
          return json({ok:false,error:'作成者認証が必要です。編集内容を控えてから、ページを開き直してログインしてください。'},401);
        }
      }
      if (pathname === '/lyric-review' && method === 'POST') {
        const b = await request.json();
        await ensureSongSettings(env);
        const song=await env.DB.prepare('SELECT lyrics FROM songs WHERE id=?').bind(b.id).first();
        if(!song || song.lyrics!==b.lyrics)return json({ok:false,error:'歌詞が変更されました。再読み込みしてください。'},409);
        if(!Array.isArray(b.add)||!Array.isArray(b.remove)||[...b.add,...b.remove].some(x=>typeof x!=='string'||!x||x.length>200))return json({ok:false},400);
        await env.DB.prepare('UPDATE songs SET lyric_review=? WHERE id=?').bind(JSON.stringify({lyrics:b.lyrics,add:b.add,remove:b.remove,approved:b.approved===true}),b.id).run();
        return json({ok:true});
      }
      if (pathname === '/song-number-swaps' && method === 'GET') {
        await ensureProductionNumberSwaps(env.DB);
        const after = Number(new URL(request.url).searchParams.get('after') || 0);
        if (!Number.isSafeInteger(after) || after < 0) return json({ok:false},400);
        const {results} = await env.DB.prepare(
          'SELECT revision, name, from_number, to_number, from_id, to_id FROM production_number_swaps WHERE revision > ? ORDER BY revision'
        ).bind(after).all();
        return json({ok:true,swaps:results});
      }
      if (numberHistory) return await handleNumberHistory(request, env.DB);
      if (pathname === '/songs/number-history/public' && method === 'GET') {
        const team = new URL(request.url).searchParams.get('team')?.trim();
        if (!team || team.length > 120) return json({ok:false,error:'球団を指定してください。'},400);
        return await handleNumberHistory(request, env.DB, team);
      }
      if(pathname.startsWith('/songs'))await ensureSongSettings(env);
      if (pathname === '/songs/intro' && method === 'POST') {
        const body = await request.json().catch(() => null);
        const valid = value => Number.isInteger(value) && value >= 0 && value <= 128;
        if (!body || !Number.isSafeInteger(body.id) || body.id < 1 ||
            !valid(body.bars) || !valid(body.previous) || typeof body.reviewed !== 'boolean') {
          return json({ok:false,error:'前奏は0〜128小節の整数で入力してください。'},400);
        }
        const result = await env.DB.prepare(
          'UPDATE songs SET intro_bars=?, intro_reviewed=1 WHERE id=? AND ((COALESCE(intro_bars,0)=? AND intro_reviewed=?) OR (intro_bars=? AND intro_reviewed=1))'
        ).bind(body.bars,body.id,body.previous,Number(body.reviewed),body.bars).run();
        if (!result.meta.changes) return json({ok:false,error:'登録内容が変更されました。一覧を読み込み直してください。'},409);
        return json({ok:true,intro_bars:body.bars,intro_reviewed:1});
      }
      if (pathname === '/songs/keys' && method === 'POST') {
        const body = await request.json().catch(() => null);
        const validKey = key => typeof key === 'string' &&
          /^(?:(?:C|C♯|D|E♭|E|F|F♯|G|A♭|A|B♭|B) (?:major|minor)|unknown)?$/.test(key);
        const rows = body?.rows;
        if (!Array.isArray(rows) || !rows.length || rows.length > 100 ||
            rows.some(row => !row || !Number.isSafeInteger(row.id) || row.id < 1 ||
              !validKey(row.key) || !validKey(row.previous)) ||
            new Set(rows.map(row => row.id)).size !== rows.length) {
          return json({ok:false,error:'キーの登録内容が無効です。'},400);
        }
        const results = await env.DB.batch(rows.map(row => env.DB.prepare(
          "UPDATE songs SET musical_key = ? WHERE id = ? AND COALESCE(musical_key, '') IN (?, ?)"
        ).bind(row.key || null, row.id, row.previous, row.key)));
        const saved = rows.filter((row, index) => results[index].meta.changes > 0).map(row => row.id);
        return json({ok:true,saved});
      }
      if (pathname === '/songs/usage-years' && method === 'POST') {
        const body = await request.json();
        const max = new Date(Date.now()+9*3600000).getUTCFullYear();
        if (!Array.isArray(body.rows) || !body.rows.length || body.rows.length > 100 || body.rows.some(r=>!r || !Number.isSafeInteger(r.id) || r.id<1 || (r.years === undefined && r.completed === undefined) ||
          (r.years !== undefined && (!Array.isArray(r.years) || r.years.some(y=>!Number.isInteger(y)||y<1936||y>max))) ||
          (r.completed !== undefined && typeof r.completed !== 'boolean'))) return json({ok:false,error:'年度データが無効です。'},400);
        if (body.rows.some(r => r.research !== undefined && (typeof r.research !== 'object' || !r.research || JSON.stringify(r.research).length > 20000 || !Array.isArray(r.years) || r.completed !== false))) return json({ok:false,error:'調査情報が無効です。'},400);
        const results = await env.DB.batch(body.rows.map(r=>env.DB.prepare(
          `UPDATE songs SET usage_years=COALESCE(?,usage_years), usage_years_completed=COALESCE(?,usage_years_completed), usage_years_research=COALESCE(?,usage_years_research) WHERE id=? AND (?=0 OR usage_years_completed=0)`
        ).bind(
          r.years === undefined ? null : JSON.stringify([...new Set(r.years)].sort((a,b)=>b-a)),
          r.completed === undefined ? (r.years === undefined ? null : 0) : Number(r.completed),
          r.research === undefined ? null : JSON.stringify(r.research), r.id, Number(r.research !== undefined)
        )));
        return json({ok:true,saved:body.rows.filter((r,i)=>results[i].meta.changes>0).map(r=>r.id)});
      }
      if (pathname === '/songs/swap-production-numbers'  && method === 'POST') {
        return await swapProductionNumbers(request, env.DB);
      }

      const statsResponse=await handleCommunityStats(request,env);
      if(statsResponse)return statsResponse;
      const shortShareResponse=await handleShortShare(request,env);
      if(shortShareResponse)return shortShareResponse;
      const quizRoomResponse=await handleQuizRoom(request,env);
      if(quizRoomResponse)return quizRoomResponse;
      const url =
        new URL(request.url);
      // ==========================================
      // 動作確認
      // GET /
      // ==========================================
      if (
        url.pathname === "/" &&
        request.method === "GET"
      ) {
        return json({
          ok: true,
          service: "OUENKA BASE DATA API",
          version: "1.2.1",
          build: WORKER_BUILD,
          database: "connected"
        });
      }
      // ==========================================
      // 公開中コードの確認（YouTube APIを消費しない）
      if (url.pathname === "/lineup/version" && request.method === "GET") {
        return json({ok:true,build:WORKER_BUILD,selection:"viewcount_exclude_opening_require_1-9"});
      }
      // ==========================================
      // 応援歌一覧
      // GET /songs
      // ==========================================
      if (
        url.pathname === "/songs" &&
        request.method === "GET"
      ) {
        const result =
          await env.DB.prepare(`
            SELECT
              id,
              player_name,
              reading,
              team,
              player_type,
              uniform_number,
              production_number,
              lyrics,
              lyric_review,
              usage_years,
              usage_years_completed,
              usage_years_research,
              musical_key,
              tempo,
              is_generic,
              is_pitcher_song,
              random_excluded,
              intro_bars, intro_reviewed, is_chance_theme, is_other_theme,
              audio_filename,
              garageband_filename,
              melody_filename,
              chord_filename,
              bass_filename,
              created_at
            FROM songs
            ORDER BY
              player_name ASC,
              production_number ASC
          `)
          .all();
        return json({
          ok: true,
          count: result.results.length,
          songs: result.results
        });
      }
      // ==========================================
      // 1曲取得
      // GET /songs/1
      // ==========================================
      if (
        request.method === "GET" &&
        /^\/songs\/\d+$/.test(
          url.pathname
        )
      ) {
        const id =
          Number(
            url.pathname
              .split("/")
              .pop()
          );
        const song =
          await env.DB.prepare(`
            SELECT
              id,
              player_name,
              reading,
              team,
              player_type,
              uniform_number,
              production_number,
              lyrics,
              tempo,
              is_generic,
              is_pitcher_song,
              random_excluded,
              intro_bars, intro_reviewed, is_chance_theme, is_other_theme,
              audio_filename,
              garageband_filename,
              melody_filename,
              chord_filename,
              bass_filename,
              created_at
            FROM songs
            WHERE id = ?
          `)
          .bind(id)
          .first();
        if (!song) {
          return json(
            {
              ok: false,
              error: "登録データが見つかりません"
            },
            404
          );
        }
        return json({
          ok: true,
          song
        });
      }
      // ==========================================
      // 選手検索
      // GET /songs/search?q=郡司
      // ==========================================
      if (
        url.pathname === "/songs/search" &&
        request.method === "GET"
      ) {
        const q =
          (
            url.searchParams.get("q") ||
            ""
          )
          .trim();
        if (!q) {
          return json({
            ok: true,
            count: 0,
            songs: []
          });
        }
        const keyword =
          `%${q}%`;
        const result =
          await env.DB.prepare(`
            SELECT
              id,
              player_name,
              reading,
              team,
              player_type,
              uniform_number,
              production_number,
              lyrics,
              tempo,
              is_generic,
              is_pitcher_song,
              random_excluded,
              intro_bars, intro_reviewed, is_chance_theme, is_other_theme,
              audio_filename,
              garageband_filename,
              melody_filename,
              chord_filename,
              bass_filename,
              created_at
            FROM songs
            WHERE
              player_name LIKE ?
              OR reading LIKE ?
            ORDER BY
              player_name ASC,
              production_number ASC
            LIMIT 10
          `)
          .bind(
            keyword,
            keyword
          )
          .all();
        return json({
          ok: true,
          count: result.results.length,
          songs: result.results
        });
      }
      // ==========================================
      // 次の制作番号
      // GET /songs/next-number?name=郡司裕也
      // ==========================================
      if (
        url.pathname === "/songs/next-number" &&
        request.method === "GET"
      ) {
        const name =
          (
            url.searchParams.get("name") ||
            ""
          )
          .trim();
        if (!name) {
          return json(
            {
              ok: false,
              error: "選手名が必要です"
            },
            400
          );
        }
        const row =
          await env.DB.prepare(`
            SELECT
              COUNT(*) AS song_count,
              COALESCE(MAX(production_number), 0) AS max_production_number
            FROM songs
            WHERE player_name = ?
          `)
          .bind(name)
          .first();
        const count =
          Number(
            row?.song_count || 0
          );
        return json({
          ok: true,
          player_name: name,
          registered_count: count,
          next_production_number:
            Number(row?.max_production_number || 0) + 1
        });
      }
      // ==========================================
      // 新規登録
      // POST /songs
      // ==========================================
      if (
        url.pathname === "/songs" &&
        request.method === "POST"
      ) {
        let body;
        try {
          body =
            await request.json();
        } catch {
          return json(
            {
              ok: false,
              error:
                "JSONデータを読み込めませんでした"
            },
            400
          );
        }
        if(body.tempo!==undefined&&![170,140].includes(body.tempo))return json({ok:false,error:"テンポは170または140を選択してください。"},400);
        const playerName =
          clean(
            body.player_name
          );
        const reading =
          clean(
            body.reading
          );
        const team =
          clean(
            body.team
          );
        const playerType =
          clean(
            body.player_type
          );
        const uniformNumber =
          parseNumberOrNull(
            body.uniform_number
          );
        const lyrics =
          String(
            body.lyrics ?? ""
          );
        const audioFilename =
          clean(
            body.audio_filename
          );
        const garageBandFilename =
          clean(
            body.garageband_filename
          );
        const melodyFilename =
          clean(
            body.melody_filename
          );
        const chordFilename =
          clean(
            body.chord_filename
          );
        const bassFilename =
          clean(
            body.bass_filename
          );
        const validation =
          validateSong(
            playerName,
            team,
            playerType
          );
        if (validation) {
          return json(
            {
              ok: false,
              error: validation
            },
            400
          );
        }
        // ========================================
        // 制作番号自動採番
        // ========================================
        const countRow =
          await env.DB.prepare(`
            SELECT
              COALESCE(MAX(production_number), 0) AS max_production_number
            FROM songs
            WHERE player_name = ?
          `)
          .bind(playerName)
          .first();
        const productionNumber =
          Number(
            countRow?.max_production_number || 0
          ) + 1;
        // ========================================
        // INSERT
        // ========================================
        const result =
          await env.DB.prepare(`
            INSERT INTO songs (
              player_name,
              reading,
              team,
              player_type,
              uniform_number,
              production_number,
              lyrics,
              audio_filename,
              garageband_filename,
              melody_filename,
              chord_filename,
              bass_filename,
              tempo,
              is_generic,
              is_pitcher_song,
              random_excluded, intro_bars, is_chance_theme, is_other_theme
            )
            VALUES (
              ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
          `)
          .bind(
            playerName,
            reading,
            team,
            playerType,
            uniformNumber,
            productionNumber,
            lyrics,
            audioFilename,
            garageBandFilename,
            melodyFilename,
            chordFilename,
            bassFilename,
            body.tempo===140?140:170,
            body.is_generic===true||body.is_generic===1?1:0,
            body.is_pitcher_song===true||body.is_pitcher_song===1?1:0,
            body.random_excluded===true||body.random_excluded===1?1:0,
Math.max(0,Math.min(128,Math.floor(Number(body.intro_bars)||0))),
Number(body.is_chance_theme===true||body.is_chance_theme===1),
Number(body.is_other_theme===true||body.is_other_theme===1)
          )
          .run();
        return json(
          {
            ok: true,
            message: "登録しました",
            id:
              result.meta.last_row_id,
            player_name:
              playerName,
            production_number:
              productionNumber
          },
          201
        );
      }
      // ==========================================
      // 既存データ更新
      // PUT /songs/1
      // ==========================================
      if (
        request.method === "PUT" &&
        /^\/songs\/\d+$/.test(
          url.pathname
        )
      ) {
        const id =
          Number(
            url.pathname
              .split("/")
              .pop()
          );
        const current =
          await env.DB.prepare(`
            SELECT *
            FROM songs
            WHERE id = ?
          `)
          .bind(id)
          .first();
        if (!current) {
          return json(
            {
              ok: false,
              error:
                "更新するデータが見つかりません"
            },
            404
          );
        }
        let body;
        try {
          body =
            await request.json();
        } catch {
          return json(
            {
              ok: false,
              error:
                "JSONデータを読み込めませんでした"
            },
            400
          );
        }
        if(body.tempo!==undefined&&![170,140].includes(body.tempo))return json({ok:false,error:"テンポは170または140を選択してください。"},400);
        const playerName =
          hasOwn(
            body,
            "player_name"
          )
            ? clean(
                body.player_name
              )
            : current.player_name;
        const reading =
          hasOwn(
            body,
            "reading"
          )
            ? clean(
                body.reading
              )
            : current.reading;
        const team =
          hasOwn(
            body,
            "team"
          )
            ? clean(
                body.team
              )
            : current.team;
        const playerType =
          hasOwn(
            body,
            "player_type"
          )
            ? clean(
                body.player_type
              )
            : current.player_type;
        const uniformNumber =
          hasOwn(
            body,
            "uniform_number"
          )
            ? parseNumberOrNull(
                body.uniform_number
              )
            : current.uniform_number;
        const lyrics =
          hasOwn(
            body,
            "lyrics"
          )
            ? String(
                body.lyrics ?? ""
              )
            : current.lyrics;
        const audioFilename =
          hasOwn(
            body,
            "audio_filename"
          )
            ? clean(
                body.audio_filename
              )
            : current.audio_filename;
        const garageBandFilename =
          hasOwn(
            body,
            "garageband_filename"
          )
            ? clean(
                body.garageband_filename
              )
            : current.garageband_filename;
        const melodyFilename =
          hasOwn(
            body,
            "melody_filename"
          )
            ? clean(
                body.melody_filename
              )
            : current.melody_filename;
        const chordFilename =
          hasOwn(
            body,
            "chord_filename"
          )
            ? clean(
                body.chord_filename
              )
            : current.chord_filename;
        const bassFilename =
          hasOwn(
            body,
            "bass_filename"
          )
            ? clean(
                body.bass_filename
              )
            : current.bass_filename;
        const validation =
          validateSong(
            playerName,
            team,
            playerType
          );
        if (validation) {
          return json(
            {
              ok: false,
              error: validation
            },
            400
          );
        }
        // ========================================
        // UPDATE
        // ========================================
        const productionNumber = hasOwn(body, "production_number")
          ? body.production_number
          : current.production_number;
        if (hasOwn(body, "production_number") && (!Number.isSafeInteger(productionNumber) || productionNumber < 1)) {
          return json({ok:false,error:"制作番号は1以上の整数で入力してください。"},400);
        }

        const numberChanged = Number(productionNumber) !== Number(current.production_number);
        const identityChanged = numberChanged || playerName !== current.player_name;
        const duplicate = json({ok:false,error:"同じ選手名と制作番号の応援歌が既に登録されています。「制作番号を入れ替える」を使ってください。"},409);
        if (identityChanged) {
          const existing = await env.DB.prepare(
            "SELECT id FROM songs WHERE player_name = ? AND production_number = ? AND id <> ?"
          ).bind(playerName, productionNumber, id).first();
          if (existing) return duplicate;
        }
        if (numberChanged) {
          const folder = [playerName, productionNumber].map(encodeURIComponent).join("/");
          const file = encodeURIComponent(audioFilename || "audio.m4a");
          const url = "https://adhdpad.github.io/ouenka-base/" + encodeURIComponent("データ") + "/" + folder + "/" + file;
          const audio = await fetch(url, {method:"HEAD",cache:"no-store",signal:AbortSignal.timeout(8000)}).catch(() => null);
          if (!audio?.ok || audio.headers.get("Content-Type")?.startsWith("text/html")) {
            return json({
              ok:false,
              error:`変更先の公開音源を確認できません。GitHubの「データ/${playerName}/${productionNumber}/」に音源一式を配置し、Pagesへの反映後に更新してください。`
            },409);
          }
        }

        const result = await env.DB.prepare(`
          UPDATE songs
          SET
            player_name = ?,
            production_number = ?,
            reading = ?,
            team = ?,
            player_type = ?,
            uniform_number = ?,
            lyrics = ?,
            audio_filename = ?,
            garageband_filename = ?,
            melody_filename = ?,
            chord_filename = ?,
            bass_filename = ?,
            tempo = ?,
            is_generic = ?,
            is_pitcher_song = ?,
            random_excluded = ?, intro_bars = ?, is_chance_theme = ?, is_other_theme = ?
          WHERE id = ?
            AND (? = 0 OR NOT EXISTS (
              SELECT 1 FROM songs WHERE player_name = ? AND production_number = ? AND id <> ?
            ))
        `)
        .bind(
          playerName,
          productionNumber,
          reading,
          team,
          playerType,
          uniformNumber,
          lyrics,
          audioFilename,
          garageBandFilename,
          melodyFilename,
          chordFilename,
          bassFilename,
          hasOwn(body,"tempo")?(body.tempo===140?140:170):(current.tempo||170),
          hasOwn(body,"is_generic")?(body.is_generic===true||body.is_generic===1?1:0):(current.is_generic||0),
          hasOwn(body,"is_pitcher_song")?(body.is_pitcher_song===true||body.is_pitcher_song===1?1:0):(current.is_pitcher_song||0),
          hasOwn(body,"random_excluded")?(body.random_excluded===true||body.random_excluded===1?1:0):(current.random_excluded||0),
          hasOwn(body,"intro_bars")?Math.max(0,Math.min(128,Math.floor(Number(body.intro_bars)||0))):(current.intro_bars||0), hasOwn(body,"is_chance_theme")?Number(body.is_chance_theme===true||body.is_chance_theme===1):(current.is_chance_theme||0), hasOwn(body,"is_other_theme")?Number(body.is_other_theme===true||body.is_other_theme===1):(current.is_other_theme||0),
          id, Number(identityChanged), playerName, productionNumber, id
        )
        .run();
        if (result.meta.changes === 0) return duplicate;
        const updated =
          await env.DB.prepare(`
            SELECT
              id,
              player_name,
              reading,
              team,
              player_type,
              uniform_number,
              production_number,
              lyrics,
              tempo,
              is_generic,
              is_pitcher_song,
              random_excluded,
              intro_bars, intro_reviewed, is_chance_theme, is_other_theme,
              audio_filename,
              garageband_filename,
              melody_filename,
              chord_filename,
              bass_filename,
              created_at
            FROM songs
            WHERE id = ?
          `)
          .bind(id)
          .first();
        return json({
          ok: true,
          message: "更新しました",
          song: updated
        });
      }
      // ==========================================
      // ★ 登録データ削除
      // DELETE /songs/1
      // ==========================================
      if (
        request.method === "DELETE" &&
        /^\/songs\/\d+$/.test(
          url.pathname
        )
      ) {
        const id =
          Number(
            url.pathname
              .split("/")
              .pop()
          );
        // 削除するデータを確認
        const current =
          await env.DB.prepare(`
            SELECT
              id,
              player_name,
              production_number
            FROM songs
            WHERE id = ?
          `)
          .bind(id)
          .first();
        if (!current) {
          return json(
            {
              ok: false,
              error:
                "削除するデータが見つかりません"
            },
            404
          );
        }
        // D1から削除
        await env.DB.prepare(`
          DELETE FROM songs
          WHERE id = ?
        `)
        .bind(id)
        .run();
        return json({
          ok: true,
          message: "削除しました",
          id: id,
          player_name:
            current.player_name,
          production_number:
            current.production_number
        });
      }
      // ==========================================
      // ==========================================
      // YouTube 1-9 検索（APIキーはCloudflare Secret）
      // GET /lineup/suggest?team=日本ハム&year=2024
      // POST /lineup/suggest  {"team":"日本ハム","year":2024}
      // ==========================================
      if (["/lineup/suggest", "/lineup/search", "/youtube/search"].includes(url.pathname)
          && ["GET", "POST"].includes(request.method)) {
        let params = {};
        if (request.method === "POST") {
          try { params = await request.json(); }
          catch { return json({ok:false,error:"JSON形式が正しくありません"},400); }
        }
        const team = clean(params.team ?? params.teamName ?? params.team_name ?? url.searchParams.get("team") ?? url.searchParams.get("teamName") ?? url.searchParams.get("team_name"));
        const year = Number(params.year ?? url.searchParams.get("year"));
        if (!team || team.length > 80 || !Number.isInteger(year) || year < 1936 || year > 2100) {
          return json({ok:false,error:"球団名(team)と年度(year)を指定してください"},400);
        }
        
        try {
          // 今回は指定条件のYouTube人気順を優先。確認済みD1打順による先取りは行わない。
          if (!env.YOUTUBE_API_KEY) return json({ok:false,error:"YOUTUBE_API_KEY が設定されていません"},503);
          return json({...await youtubeLineupSearch(team, year, env.YOUTUBE_API_KEY), build:WORKER_BUILD});
        }
        catch (error) {
          console.error("YouTube lookup failed", error);
          return json({ok:false,error:error.message || "YouTube検索に失敗しました"},502);
        }
      }
      // 管理者のみ確認済み1-9を登録。公開画面に秘密鍵は埋め込まない。
      if (url.pathname === "/lineup/verified" && request.method === "POST") {
        const supplied = request.headers.get("X-Lineup-Admin-Key") || "";
        if (!env.LINEUP_ADMIN_KEY || supplied !== env.LINEUP_ADMIN_KEY)
          return json({ok:false,error:"管理者認証に失敗しました"},403);
        let body;
        try { body = await request.json(); } catch { return json({ok:false,error:"JSON形式が不正です"},400); }
        const team = clean(body.team), year = Number(body.year), lineup = body.lineup;
        const sourceUrl = clean(body.sourceUrl);
        if (!team || team.length > 80 || !Number.isInteger(year) || year < 1936 || year > 2100 ||
            !Array.isArray(lineup) || lineup.length !== 9 || !/^https:\/\//.test(sourceUrl))
          return json({ok:false,error:"球団・年度・9人の打順・出典URLを確認してください"},400);
        const entries = lineup.map((r,i)=>({order:i+1,name:clean(r.name),position:clean(r.position)}));
        if (entries.some(r=>!r.name || !r.position || r.name.length>80 || r.position.length>30) ||
            new Set(entries.map(r=>normalizeLineupName(r.name))).size!==9)
          return json({ok:false,error:"9人の氏名・守備位置・重複を確認してください"},400);
        // D1 batchで一括登録。事前に付属SQLでテーブル作成が必要。
        const statements=[env.DB.prepare("DELETE FROM season_lineup_verified WHERE year=? AND team=?").bind(year,team),
          ...entries.map(r=>env.DB.prepare(`INSERT INTO season_lineup_verified (year,team,batting_order,player_name,position,source_url) VALUES (?,?,?,?,?,?)`).bind(year,team,r.order,r.name,r.position,sourceUrl))];
        await env.DB.batch(statements);
        return json({ok:true,saved:9,team,year});
      }
      // Not Found
      // ==========================================
      return json(
        {
          ok: false,
          error: "Not Found"
        },
        404
      );
    } catch (error) {
      console.error(error);
      return json(
        {
          ok: false,
          error:
            error?.message ||
            String(error)
        },
        500
      );
    }
  }
};
// ==============================================
// 必須項目チェック
// ==============================================
function validateSong(
  playerName,
  team,
  playerType
) {
  if (!playerName) {
    return "選手名がありません";
  }
  if (!team) {
    return "球団がありません";
  }
  if (
    playerType !== "現在使用" &&
    playerType !== "未使用"
  ) {
    return "区分が正しくありません";
  }
  return null;
}
// ==============================================
// 数値変換
// ==============================================
function parseNumberOrNull(
  value
) {
  if (
    value === "" ||
    value === null ||
    value === undefined
  ) {
    return null;
  }
  const number =
    Number(value);
  if (
    !Number.isFinite(number)
  ) {
    return null;
  }
  return number;
}
// ==============================================
// 文字列
// ==============================================
function clean(value) {
  return String(
    value ?? ""
  ).trim();
}
// ==============================================
// プロパティ存在確認
// ==============================================
function hasOwn(
  object,
  key
) {
  return Object.prototype
    .hasOwnProperty.call(
      object,
      key
    );
}
// ==============================================
// JSONレスポンス
// ==============================================
function json(
  data,
  status = 200
) {
  return new Response(
    JSON.stringify(
      data,
      null,
      2
    ),
    {
      status,
      headers: {
        ...CORS_HEADERS,
        "Content-Type":
          "application/json; charset=UTF-8",
        "Cache-Control":
          "no-store"
      }
    }
  );
}
// YouTube Data API v3: 動画説明欄の記載をもとに打順を抽出する。
// 動画の映像・音声・字幕は解析しない。説明欄にない打順は補完しない。
async function youtubeLineupSearch(team, year, key) {
  const query = `${year} ${team} 1-9 応援歌`;
  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  // YouTube公式の再生回数順。最大50件を検索し、タイトル条件を厳密に適用する。
  searchUrl.search = new URLSearchParams({part:"snippet",type:"video",maxResults:"50",order:"viewCount",q:query,key});
  const search = await youtubeJson(searchUrl);
  const ids = (search.items || []).map(item => item.id?.videoId).filter(Boolean);
  if (!ids.length) return {ok:true,source:"youtube_popular_filtered",team,year,query,found:false,lineup:[],players:[],videos:[],message:"該当するYouTube動画が見つかりませんでした",sort:"viewCount",selection:"exclude_opening_require_1-9"};
  const detailsUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  detailsUrl.search = new URLSearchParams({part:"snippet,statistics",id:ids.join(","),key});
  const details = await youtubeJson(detailsUrl);
  const lookup = new Map((details.items || []).map(item => [item.id,item]));
  const titleAllowed = title => {
    const t = String(title||"").normalize("NFKC");
    return /1\s*[-－ー–〜~]\s*9/.test(t) && !/開幕/.test(t);
  };
  const yearMatches = title => {
    const years = [...String(title||"").matchAll(/(?:19|20)\d{2}/g)].map(x=>Number(x[0]));
    return !years.length || years.includes(year);
  };
  const isComplete = lineup => lineup.length===9 &&
    lineup.every((entry,index)=>entry.order===index+1) &&
    new Set(lineup.map(entry=>normalizeLineupName(entry.name))).size===9;
  const videos = ids.map((id,index) => {
    const item = lookup.get(id) || {};
    const snippet = item.snippet || {};
    const title = snippet.title || "";
    const eligible = titleAllowed(title) && yearMatches(title);
    const lineup = eligible ? parseDescriptionLineup(snippet.description || "") : [];
    return {
      id,videoId:id,url:`https://www.youtube.com/watch?v=${id}`,
      title,channel:snippet.channelTitle||"",publishedAt:snippet.publishedAt||"",
      viewCount:Number(item.statistics?.viewCount||0),searchRank:index+1,
      eligible,excludedReason:eligible?null:(!titleAllowed(title)?"開幕を含む、またはタイトルに1-9がない":"指定年度と不一致"),
      lineup,players:lineup.map(x=>x.name),descriptionHasLineup:isComplete(lineup)
    };
  });
  // 再生回数が多い順で候補を判定。9人が取れない動画は次の人気動画へ。
  const eligible = videos.filter(v=>v.eligible).sort((a,b)=>b.viewCount-a.viewCount || a.searchRank-b.searchRank);
  const best = eligible.find(v=>isComplete(v.lineup)) || null;
  const lineup = best?.lineup || [];
  return {
    ok:true,source:"youtube_popular_filtered",team,year,query,
    found:!!best,lineup,players:lineup.map(x=>x.name),video:best,
    selectedRank:best?.searchRank??null,inspectedCount:videos.length,
    eligibleCount:eligible.length,videos,seasonStatsVerified:false,
    sort:"viewCount",selection:"exclude_opening_require_1-9",
    message:best
      ? `「開幕」を含まず「1-9」を含む動画を再生回数順に確認し、${best.searchRank}位の動画説明欄から9人の打順を取得しました。`
      : "条件に合う動画は検索しましたが、概要欄から9人の打順を取得できませんでした。映像は解析していません。",
    extraction:"first_complete_description_in_viewcount_order"
  };
}
async function youtubeJson(url) {
  const response = await fetch(url.toString(), {headers:{Accept:"application/json"}});
  const data = await response.json().catch(()=>({}));
  if (!response.ok) {
    const reason = data.error?.errors?.[0]?.reason;
    const msg = reason === "quotaExceeded" ? "YouTube APIの本日の利用枠を超えました" :
      reason === "keyInvalid" ? "YouTube APIキーが無効です" :
      data.error?.message || `YouTube API エラー (${response.status})`;
    throw new Error(msg);
  }
  return data;
}
// 選手名の先頭に付く守備位置を選手名から分離する。
function normalizeLineupName(raw){
  return String(raw||"").normalize("NFKC")
    .replace(/^(?:DH|[投捕一二三遊左中右指代])[\s　]+/i,"")
    .replace(/[\s　・･]/g,"").toLowerCase();
}
function parseDescriptionLineup(description) {
  const found=new Map();
  const positions={投:"投手",捕:"捕手",一:"一塁手",二:"二塁手",三:"三塁手",遊:"遊撃手",左:"左翼手",中:"中堅手",右:"右翼手",指:"指名打者",DH:"指名打者",代:"代打"};
  for(const raw of String(description||"").split(/\r?\n/).slice(0,400)){
    const line=raw.trim();
    const m=line.match(/^(?:([1-9])\s*(?:番打者|番|[.．、:：)）]|\s+)|([①②③④⑤⑥⑦⑧⑨]))\s*(.*)$/u);
    if(!m)continue;
    const order=m[1]?Number(m[1]):"①②③④⑤⑥⑦⑧⑨".indexOf(m[2])+1;
    let value=m[3].replace(/^[:：\s\-ー]+/,"").replace(/\s*(?:\/\/|#|https?:\/\/).*$/,"").trim();
    let position="";
    const bracket=value.match(/^[（(]\s*(DH|[投捕一二三遊左中右指代])\s*[）)]\s*(.+)$/i);
    if(bracket){position=positions[bracket[1].toUpperCase()]||positions[bracket[1]]||"";value=bracket[2].trim()}
    const prefix=value.match(/^(DH|[投捕一二三遊左中右指代])[\s　]+(.+)$/i);
    if(prefix){position=positions[prefix[1].toUpperCase()]||positions[prefix[1]]||"";value=prefix[2].trim()}
    const suffix=value.match(/^(.+?)\s*[（(]\s*(DH|[投捕一二三遊左中右指代])\s*[）)]$/i);
    if(suffix){value=suffix[1].trim();position=positions[suffix[2].toUpperCase()]||positions[suffix[2]]||position}
    if(!value||value.length>24||/https?:|応援歌|歌詞|チャンネル|登録|高評価|メドレー|再生リスト|©|好きすぎる/.test(value))continue;
    if(!found.has(order))found.set(order,{order,name:value,...(position?{position}:{})});
  }
  return [...found.values()].sort((a,b)=>a.order-b.order);
}

// 出典を確認して登録した年度別スタメン実績だけを使用する。
// D1のseason_lineup_verifiedテーブルが未作成・未登録ならYouTube候補にフォールバック。
async function verifiedSeasonLineup(env,team,year){
  if(!env.DB)return null;
  let rows;
  try{
    const r=await env.DB.prepare(`SELECT batting_order, player_name, position, source_url
      FROM season_lineup_verified WHERE year=? AND team=? ORDER BY batting_order`)
      .bind(year,team).all();
    rows=r.results||[];
  }catch(e){
    if(/no such table/i.test(String(e?.message||e)))return null;
    throw e;
  }
  if(rows.length!==9||rows.some((r,i)=>Number(r.batting_order)!==i+1||!r.player_name||!r.position||!r.source_url))return null;
  if(new Set(rows.map(r=>normalizeLineupName(r.player_name))).size!==9)return null;
  return {ok:true,source:"verified_lineup",team,year,found:true,
    lineup:rows.map(r=>({order:Number(r.batting_order),name:r.player_name,position:r.position})),
    players:rows.map(r=>r.player_name),sourceUrl:rows[0].source_url,
    seasonStatsVerified:false,message:"管理者が出典を確認して保存した1-9です。",extraction:"curated_season_stats"};
}

// worker.jsにも同じ処理を組み込み済み。既存Workerに差分追加する場合の独立したハンドラー。
// URL処理の先頭で await handleFavoriteShare(request, env) を呼び、Responseが返ったらreturnする。
async function handleQuizRoom(request,env){
 const url=new URL(request.url),base='/quiz/rooms';if(url.pathname!==base&&!url.pathname.startsWith(base+'/'))return null;
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...CORS_HEADERS,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
 const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})};
 try{
  if(request.method!=='POST')return reply({ok:false,error:'POSTで操作してください。'},405);
  if(!env.DB)return reply({ok:false,error:'DBが設定されていません。'},503);
  const raw=await request.text();if(new TextEncoder().encode(raw).length>1000000)fail('送信データが大きすぎます。',413);
  let body;try{body=JSON.parse(raw)}catch{fail('データ形式を確認してください。')}
  if(!body||typeof body!=='object')fail('データ形式を確認してください。');
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS quiz_rooms (code TEXT PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL, expires INTEGER NOT NULL)').run();
  const now=Date.now(),name=String(body.name||'').trim().slice(0,20);
  const cleanSong=s=>({name:String(s?.name||'').slice(0,120),team:String(s?.team||'').slice(0,120),productionNumber:String(s?.productionNumber||'1').slice(0,10)});
  const answerKey=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\s・･]/g,'');
  // A hint is valid only for the question that recorded it.
  const hintLevel=(room,id)=>room.hintAt===room.at?room.hints?.[id]||1:1;
  const correctAnswer=(room,answer)=>!!answer&&(answer.correct??(answer.choice===room.questions[room.at].correct));
  // Results are retained after the host advances. Never return another member's history.
  const personalResults=(room,id)=>{
   const history=room.resultHistory?.[id]||[];
   return history.map(r=>({at:r.at,correct:r.correct,revealedAt:r.revealedAt,song:room.questions[r.at]?.song})).filter(r=>r.song);
  };
  const rememberResults=room=>{
   room.resultHistory??={};
   for(const member of room.members){
    const answer=room.answers[member.id];
    if(!answer)continue; // Explicit skips are answers; unanswered members are not counted.
    const history=room.resultHistory[member.id]??=[];
    if(!history.some(r=>r.at===room.at))history.push({at:room.at,correct:!!correctAnswer(room,answer),revealedAt:Date.now()});
   }
  };
  const view=(room,token)=>{
   const me=room.members.find(m=>m.token===token);if(!me)fail('参加情報が無効です。もう一度参加してください。',403);
   const q=room.questions[room.at],revealed=room.stage==='reveal'||room.stage==='finished',buzz=room.settings.buzz===true;
   return {ok:true,code:room.code,stage:room.stage,at:room.at,total:room.questions.length,expires:room.expires,host:me.id===room.host,me:me.id,myResults:personalResults(room,me.id),settings:room.settings,endedEarly:!!room.endedEarly,
    members:room.members.map(m=>({id:m.id,name:m.name,score:m.score,answered:!!room.answers[m.id],choice:revealed?room.answers[m.id]?.choice:undefined,correct:revealed?!!correctAnswer(room,room.answers[m.id]):undefined,...(buzz?{buzzed:Number.isInteger(room.buzzes?.[m.id]),buzzMs:revealed||m.id===me.id?room.buzzes?.[m.id]??null:undefined,awarded:revealed?room.answers[m.id]?.awarded??0:undefined}:{})})),
    hintAt:room.at,hintLevel:hintLevel(room,me.id),question:room.stage!=='lobby'&&q?{song:q.song,basePrompt:q.hints?.[0]?.prompt??q.prompt,prompt:q.hints?.[hintLevel(room,me.id)-1]?.prompt??q.prompt,lyricLines:q.lyricLines??room.settings.lyricLines,canExtendLyrics:!buzz&&hintLevel(room,me.id)<(q.hints?.length||0),choices:room.settings.answerMode==='search'?[]:q.choices,answerName:revealed?q.choices[q.correct]:undefined,randomValue:q.randomValue,randomCycle:q.randomCycle,correct:revealed?q.correct:undefined}:null};
  };
  if(url.pathname===base){
   if(!name)fail('参加名を入力してください。');
   if(!Array.isArray(body.questions)||!body.questions.length||body.questions.length>100)fail('問題数は1〜100問です。');
   const input=body.settings||{},modern=input.version===2;
   const settings={version:modern?2:1,kind:['lyrics','chord'].includes(input.kind)?input.kind:'audio',buzz:modern&&input.buzz===true,
    answerMode:modern&&input.answerMode==='search'?'search':'choices',
    unit:modern||input.unit==='bars'?'bars':'seconds',bars:modern?1:([1,2,4,8,16].includes(Number(input.bars))?Number(input.bars):1),
    seconds:[5,10,20].includes(Number(input.seconds))?Number(input.seconds):10,
    excerpt:input.excerpt==='start'||modern&&input.excerpt==='custom'?input.excerpt:'random',
    startBar:Math.max(1,Math.min(128,Math.floor(Number(input.startBar)||1))),
    lyricLines:Math.max(1,Math.min(4,Math.floor(Number(input.lyricLines)||1))),
    team:String(input.team||'').slice(0,120),active:['active','ob'].includes(input.active)?input.active:'all',
    excludePitchers:input.excludePitchers===true};
   if(modern&&body.questions.length>25)fail('問題数は25問までです。');
   const names=values=>Array.isArray(values)?values.slice(0,2000).map(answerKey).filter(Boolean):[];
   const questions=body.questions.map(q=>{
    if(!q||!Array.isArray(q.choices)||q.choices.length<(settings.answerMode==='search'?1:4)||q.choices.length>10||
       !Number.isInteger(q.correct)||q.correct<0||q.correct>=q.choices.length)fail('問題の形式を確認してください。');
    const choices=q.choices.map(n=>String(n).slice(0,120));
    if(choices.some(n=>!n)||new Set(choices.map(answerKey)).size!==choices.length)fail('選択肢を確認してください。');
    const lyricLines=Math.max(1,Math.min(settings.lyricLines,Math.floor(Number(q.lyricLines)||settings.lyricLines)));
    const hints=modern&&settings.kind==='lyrics'&&Array.isArray(q.hints)?q.hints.slice(0,5-lyricLines).map(h=>({
     prompt:String(h?.prompt||'').slice(0,8000),accepted:names(h?.accepted)
    })):[];
    return {song:{...cleanSong(q.song),...((settings.buzz||settings.kind==='audio')?{tempo:Number(q.song?.tempo)===140?140:170,mainStartBar:Math.max(1,Math.min(128,Math.floor(Number(q.song?.mainStartBar)||1)))}:{})},prompt:String(q.prompt||'').slice(0,8000),choices,correct:q.correct,
     lyricLines,hints,accepted:names(q.accepted),randomValue:Number.isFinite(q.randomValue)&&q.randomValue>=0&&q.randomValue<1?q.randomValue:Math.random(),
     ...(Number.isSafeInteger(q.randomCycle)&&q.randomCycle>=0&&q.randomCycle<=2147483647?{randomCycle:q.randomCycle}:{})};
   });
   await env.DB.prepare('DELETE FROM quiz_rooms WHERE expires <= ?').bind(now).run();
   for(let i=0;i<5;i++){
    const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',bytes=crypto.getRandomValues(new Uint8Array(8)),code=Array.from(bytes,b=>alphabet[b&31]).join(''),token=crypto.randomUUID(),id=crypto.randomUUID(),expires=now+7200000;
    const room={code,host:id,expires,stage:'lobby',at:0,settings,questions,members:[{id,token,name,score:0}],answers:{},hints:{},hintAt:0,buzzes:{}};
    const result=await env.DB.prepare('INSERT OR IGNORE INTO quiz_rooms (code,data,revision,expires) VALUES (?,?,0,?)').bind(code,JSON.stringify(room),expires).run();
    if(result.meta?.changes)return reply({...view(room,token),token},201);
   }fail('ルームを作成できませんでした。もう一度お試しください。',503);
  }
  const match=url.pathname.match(/^\/quiz\/rooms\/([A-Z2-9]{8})\/(join|state|start|buzz|answer|hint|reveal|next|leave)$/);if(!match)fail('参加コードを確認してください。',404);
  const [,code,action]=match;
  for(let attempt=0;attempt<8;attempt++){
   const row=await env.DB.prepare('SELECT data,revision,expires FROM quiz_rooms WHERE code = ?').bind(code).first();if(!row||row.expires<=now)fail('ルームが見つかりません。有効期限は作成から2時間です。',404);
   const room=JSON.parse(row.data);let token=String(body.token||''),me=room.members.find(m=>m.token===token);
   if(action==='join'){
    if(!me){if(room.stage!=='lobby')fail('開始後は新しく参加できません。',409);if(room.members.length>=12)fail('参加できるのは12人までです。',409);if(!name)fail('参加名を入力してください。');token=crypto.randomUUID();me={id:crypto.randomUUID(),token,name,score:0};room.members.push(me)}
   }else if(!me)fail('参加情報が無効です。もう一度参加してください。',403);
   if(action==='state')return reply(view(room,token));
   if(['start','reveal','next'].includes(action)&&me.id!==room.host)fail('ホストだけが操作できます。',403);
   // 操作した問題番号を照合し、再送・連打で次の問題を飛ばさない。
   if(['buzz','answer','hint','reveal','next'].includes(action)&&body.at!==room.at)fail('問題が進みました。画面を更新します。',409);
   const reveal=()=>{if(room.stage!=='question')return;if(room.settings.buzz){const fastest=Math.min(Infinity,...room.members.filter(m=>correctAnswer(room,room.answers[m.id])&&Number.isInteger(room.buzzes?.[m.id])).map(m=>room.buzzes[m.id]));for(const m of room.members){const answer=room.answers[m.id];if(!answer)continue;answer.awarded=correctAnswer(room,answer)&&Number.isInteger(fastest)&&room.buzzes?.[m.id]===fastest?1:0;m.score+=answer.awarded;}}else{for(const m of room.members){const answer=room.answers[m.id];if(correctAnswer(room,answer))m.score+=answer.points??1;}}rememberResults(room);room.stage='reveal'};
   if(action==='start'){if(room.stage!=='lobby')return reply(view(room,token));if(room.members.length<(room.settings.buzz?1:2))fail('2人以上集まってから開始してください。');room.hints={};room.hintAt=room.at;room.stage='question'}
   if(action==='buzz'){if(!room.settings.buzz)fail('早押しクイズのルームではありません。');if(room.stage!=='question'||room.answers[me.id])return reply(view(room,token));const ms=body.elapsedMs;if(!Number.isInteger(ms)||ms<0||ms>7200000)fail('タイムを確認してください。');room.buzzes??={};if(!Number.isInteger(room.buzzes[me.id]))room.buzzes[me.id]=ms;}
   if((action==='hint'||action==='answer')&&room.stage==='question'&&!room.answers[me.id]){
    if(room.hintAt!==room.at){room.hints={};room.hintAt=room.at;}
    const q=room.questions[room.at],level=hintLevel(room,me.id),modern=room.settings.version===2;
    if(action==='hint'){
     const limit=room.settings.kind==='lyrics'?q.hints?.length||0:room.settings.kind==='audio'?128:0;
     if(modern&&!room.settings.buzz&&body.level===level+1&&body.level<=limit)(room.hints??={})[me.id]=body.level;
    }else{
     const choice=body.choice,search=room.settings.answerMode==='search';
     if(room.settings.buzz&&choice!==-1&&!Number.isInteger(room.buzzes?.[me.id]))fail('先に早押ししてください。');
     const name=answerKey(String(body.answer||'').slice(0,120));
     if(search?choice!==-1&&!name:!Number.isInteger(choice)||choice< -1||choice>=q.choices.length)fail('回答を確認してください。');
     const accepted=q.hints?.[level-1]?.accepted??q.accepted??[];
     const correct=choice!==-1&&(search?!!name&&(name===answerKey(q.choices[q.correct])||accepted.includes(name)):choice===q.correct);
     const points=!modern?1:room.settings.kind==='lyrics'?Math.max(1,6-(q.lyricLines??room.settings.lyricLines)-level):room.settings.kind==='chord'?4:Math.max(0,5-level);
     room.answers[me.id]={choice,correct,points};
     if(room.members.every(m=>room.answers[m.id]))reveal();
    }
   }
   if(action==='reveal')reveal();
   if(action==='next'&&room.stage==='reveal'){rememberResults(room);if(room.at+1===room.questions.length)room.stage='finished';else{room.at++;room.answers={};room.hints={};room.hintAt=room.at;room.buzzes={};room.stage='question'}}
   if(action==='leave'){
    if(me.id===room.host){room.endedEarly=room.stage!=='finished';room.stage='finished'}else{room.members=room.members.filter(m=>m.id!==me.id);delete room.answers[me.id];if(room.buzzes)delete room.buzzes[me.id];if(room.stage==='question'&&room.members.every(m=>room.answers[m.id]))reveal()}
   }
   const result=await env.DB.prepare('UPDATE quiz_rooms SET data = ?, revision = revision + 1 WHERE code = ? AND revision = ?').bind(JSON.stringify(room),code,row.revision).run();
   if(result.meta?.changes)return action==='leave'?reply({ok:true}):reply({...view(room,token),...(action==='join'?{token}:{})});
  }
  return reply({ok:false,error:'回答が集中しています。もう一度お試しください。'},409);
 }catch(error){return reply({ok:false,error:error.status?error.message:'ルームを利用できません。Workerの更新とDB設定を確認してください。'},error.status||503)}
}

// Embedded in worker.js. Uses the existing DB binding; tables are created automatically.
function validateBulkShare(data) {
 const invalid=()=>{throw Object.assign(Error('一括共有データの形式を確認してください。'),{status:400});};
 const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const list=(value,max)=>{if(!Array.isArray(value)||value.length>max)invalid();return value;};
 const text=(value,max,required=false)=>{if(typeof value!=='string'||value.length>max||(required&&!value.trim()))invalid();return value;};
 const hex=value=>{if(!/^#[0-9a-f]{6}$/i.test(value))invalid();return value;};
 const number=(value,min,max)=>{if(!Number.isFinite(value)||value<min||value>max)invalid();return value;};
 const tracks=(value,max)=>list(value,max).map(song=>{
  if(!object(song)||!/^\d{1,10}$/.test(song.productionNumber))invalid();
  return {name:text(song.name,120,true),productionNumber:String(song.productionNumber),team:text(song.team??'',120),reading:text(song.reading??'',120),lyrics:text(song.lyrics??'',10000),id:text(song.id??'',120)};
 });
 const validators={
  playlists:value=>list(value,500).map(item=>{
   if(!object(item))invalid();
   return {id:text(item.id,120,true),name:text(item.name,200,true),color:hex(item.color),songs:tracks(item.songs,5000)};
  }),
  songbook:value=>list(value,20000).map(item=>{
   if(!object(item))invalid();
   const {name,productionNumber}=tracks([item],1)[0],quizResults={};
   for(const kind of ['lyrics','audio','chord','blank','mix'])if(typeof item.quizResults?.[kind]==='boolean')quizResults[kind]=item.quizResults[kind];
   return {name,productionNumber,heard:item.heard===true,quizCorrect:item.quizCorrect===true,quizResults};
  }),
  favorites:value=>tracks(value,5000),
  menu:value=>value===null?null:list(value,100).map(item=>text(item,50,true)),
  teamOrder:value=>list(value,50).map(item=>text(item,120,true)),
  teamColors:value=>{
   if(!Array.isArray(value))invalid();
   return list(value,50).map(item=>{
    if(!object(item)||!Array.isArray(item.colors)||item.colors.length!==3)invalid();
    return {team:text(item.team,120,true),colors:item.colors.map(hex),width:number(item.width,5,100)};
   });
  },
  theme:value=>{
   if(value===null)return null;
   if(!object(value))invalid();
   const theme={main:hex(value.main),background:hex(value.background)};
   for(const key of ['end','gradientTail','buttonText','titleText','barText'])if(value[key]!=null)theme[key]=hex(value[key]);
   for(const key of ['gradient','randomOnOpen','buttonBorder'])if(typeof value[key]==='boolean')theme[key]=value[key];
   if(value.angle!=null)theme.angle=number(value.angle,0,360);
   if(value.gradientWidth!=null)theme.gradientWidth=number(value.gradientWidth,5,100);
   for(const [key,values] of Object.entries({menuBar:['main','white'],menuButton:['main','white','gradient','transparent','bar'],buttonBackground:['solid','gradient','titlebar']})){
    if(values.includes(value[key]))theme[key]=value[key];
   }
   return theme;
  }
 };
 if(data?.version!==1||!object(data.sections))invalid();
 const keys=Object.keys(data.sections);
 if(!keys.length||keys.some(key=>!Object.hasOwn(validators,key)))invalid();
 return {version:1,sections:Object.fromEntries(keys.map(key=>[key,validators[key](data.sections[key])]))};
}

async function handleShortShare(request,env){
 const url=new URL(request.url),legacy=url.pathname==='/favorites/share'||url.pathname.startsWith('/favorites/share/');
 if(!legacy&&url.pathname!=='/share'&&!url.pathname.startsWith('/share/'))return null;
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
 const reply=(data,status=200)=>Response.json(data,{status,headers}),fail=(message,status=400)=>{throw Object.assign(Error(message),{status})};
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 try{
  if(!env.DB)fail('共有サービスのデータベースが未設定です。',503);
  if(!['GET','POST'].includes(request.method))fail('GETまたはPOSTで利用してください。',405);
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS short_shares (code TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS short_share_limits (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL)').run();
  const now=Date.now(),period=Math.floor(now/60000),ip=request.headers.get('CF-Connecting-IP')||'unknown';
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ouenka-short-share:'+ip))),n=>n.toString(16).padStart(2,'0')).join('');
  const rate=await env.DB.prepare('INSERT INTO short_share_limits (key,attempts,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(hash+':'+request.method+':'+period,(period+2)*60000).first();
  if(rate.attempts>(request.method==='POST'?10:12))fail('短時間に操作が続いています。1分ほど待ってからもう一度お試しください。',429);
  await env.DB.prepare('DELETE FROM short_share_limits WHERE expires_at <= ?').bind(now).run();
  function favorites(items){if(!Array.isArray(items)||items.length>500)fail('お気に入りは500曲まで共有できます。');return items.map(s=>{const name=String(s?.name||'').trim(),productionNumber=String(s?.productionNumber||'').trim(),team=String(s?.team||'').trim(),reading=String(s?.reading||'').trim();if(!name||name.length>120||!/^\d{1,10}$/.test(productionNumber)||team.length>120||reading.length>120)fail('曲の共有情報を確認してください。');return {name,productionNumber,team,reading}})}
  function validate(kind,data){
   if(data?.version!==1)fail('共有データの形式を確認してください。');
   if(kind==='bulk')return validateBulkShare(data);
   if(kind==='favorites'){const items=favorites(data.items);if(!items.length)fail('お気に入りを登録してから共有してください。');return {version:1,items}}
   if(kind==='songbook'){
    if(!Array.isArray(data.records)||data.records.length>20000)fail('図鑑の記録件数を確認してください。');
    const records=data.records.map(r=>{const name=String(r?.name||'').trim(),productionNumber=String(r?.productionNumber||'').trim();if(!name||name.length>120||!/^\d{1,10}$/.test(productionNumber))fail('図鑑の曲情報を確認してください。');return {name,productionNumber,heard:r.heard===true,quizCorrect:r.quizCorrect===true}});
    const items=favorites(data.favorites||[]);if(!records.length&&!items.length)fail('図鑑の記録またはお気に入りを追加してから共有してください。');return {version:1,records,favorites:items};
   }
   if(kind==='playlist'){
    if(!['lineup','medley'].includes(data.mode)||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>500)fail('共有する曲順を確認してください。');
    const text=(v,n)=>String(v??'').trim().slice(0,n),rows=data.rows.map(r=>{if(!r||typeof r!=='object')fail('曲の情報を確認してください。');const name=text(r.name,120),productionNumber=text(r.productionNumber,10),reuseName=text(r.reuseName,120),reuseProductionNumber=text(r.reuseProductionNumber,10);if(name&&!/^\d{1,10}$/.test(reuseName?reuseProductionNumber:productionNumber))fail('曲の制作番号を確認してください。');return {name,productionNumber,position:text(r.position,30),team:text(r.team,120),lyrics:text(r.lyrics,10000),songId:text(r.songId,80),reuseName,reuseProductionNumber,reuseMode:reuseName?text(r.reuseMode||'reuse',30):''}});
    if(!rows.some(r=>r.name))fail('曲を選択してから共有してください。');return {version:1,mode:data.mode,title:text(data.title,200),color:text(data.color||'theme',120),year:text(data.year,10),team:text(data.team,120),rows};
   }
   fail('共有データの種類を確認してください。');
  }
  if(request.method==='POST'){
   if(Number(request.headers.get('Content-Length'))>1500000)fail('共有データが大きすぎます。',413);
   const raw=await request.text();if(new TextEncoder().encode(raw).length>1500000)fail('共有データが大きすぎます。',413);
   let body;try{body=JSON.parse(raw)}catch{fail('共有データを確認してください。')}
   const kind=legacy?'favorites':body.kind,payload=validate(kind,legacy?body:body.payload),text=JSON.stringify(payload),expires=now+3600000;
   await env.DB.prepare('DELETE FROM short_shares WHERE expires_at <= ?').bind(now).run();
   for(let attempt=0;attempt<64;attempt++){
    let random;do{random=crypto.getRandomValues(new Uint32Array(1))[0]}while(random>=4294960000);
    const code=String(random%10000).padStart(4,'0');
    const result=await env.DB.prepare('INSERT OR IGNORE INTO short_shares (code,kind,payload,created_at,expires_at) VALUES (?,?,?,?,?)').bind(code,kind,text,now,expires).run();
    if(result.meta?.changes)return reply({ok:true,code,kind,expiresAt:new Date(expires).toISOString()},201);
   }
   fail('共有コードが混み合っています。しばらくして再試行してください。',503);
  }
  const code=url.pathname.slice((legacy?'/favorites/share/':'/share/').length);if(!/^\d{4}$/.test(code))fail('共有コードは数字4桁で入力してください。');
  const row=await env.DB.prepare('SELECT kind,payload,expires_at FROM short_shares WHERE code = ?').bind(code).first();
  if(!row||row.expires_at<=now)fail('共有コードが見つからないか、1時間の有効期限が切れています。作成し直してください。',404);
  if(legacy&&row.kind!=='favorites')fail('お気に入りの共有コードを入力してください。');
  const payload=JSON.parse(row.payload);return reply(legacy?{ok:true,...payload,expiresAt:new Date(row.expires_at).toISOString()}:{ok:true,kind:row.kind,payload,expiresAt:new Date(row.expires_at).toISOString()});
 }catch(e){return reply({ok:false,error:e.status?e.message:'共有サービスを利用できません。worker.jsの更新とDB設定を確認してください。'},e.status||503)}
}

async function ensureCommunityStats(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS community_favorites_r296 (client TEXT NOT NULL,song TEXT NOT NULL,active INTEGER NOT NULL,seq INTEGER NOT NULL,PRIMARY KEY(client,song))').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS community_answers (event TEXT PRIMARY KEY,song TEXT NOT NULL,kind TEXT NOT NULL,correct INTEGER NOT NULL)').run();
}

async function ensureProductionNumberSwaps(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS production_number_swaps (
    revision INTEGER PRIMARY KEY AUTOINCREMENT,
    operation TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    from_number INTEGER NOT NULL, to_number INTEGER NOT NULL,
    from_id INTEGER NOT NULL, to_id INTEGER NOT NULL
  )`).run();
}

async function handleCommunityStats(request,env){
 const url=new URL(request.url);if(url.pathname!=='/stats')return null;
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...CORS_HEADERS,'Content-Type':'application/json','Cache-Control':'no-store'}});
 try{
 if(!env.DB)return reply({ok:false,error:'DB未設定'},503);
 await ensureCommunityStats(env.DB);
 if(request.method==='GET'){
 const songs={},get=k=>songs[k]||(songs[k]={favorites:0,lyrics:{total:0,correct:0},audio:{total:0,correct:0},chord:{total:0,correct:0}});
 const [favorites,answers]=await env.DB.batch([
   env.DB.prepare('SELECT song,SUM(active) AS points FROM community_favorites_r296 GROUP BY song'),
   env.DB.prepare('SELECT song,kind,COUNT(*) AS total,SUM(correct) AS correct FROM community_answers GROUP BY song,kind')
 ]);
 for(const r of favorites.results)get(r.song).favorites=r.points;
 for(const r of answers.results)get(r.song)[r.kind]={total:r.total,correct:r.correct};
 return reply({ok:true,generation:"favorites-r296",songs});
 }
 if(request.method!=='POST')return reply({ok:false},405);
 if(Number(request.headers.get('content-length'))>4096)return reply({ok:false},413);
 const b=await request.json();if(typeof b.song!=='string'||b.song.length>160||!/^.+#\d{1,10}$/.test(b.song)||typeof b.client!=='string'||b.client.length>80||typeof b.event!=='string'||b.event.length>160)return reply({ok:false},400);
 const revision=b.swapRevision;
 if(revision!==undefined && (!Number.isSafeInteger(revision)||revision<0))return reply({ok:false},400);
 if(revision!==undefined)await ensureProductionNumberSwaps(env.DB);
 const guard=revision===undefined?'':' WHERE (SELECT COALESCE(MAX(revision),0) FROM production_number_swaps)=?';
 const values=revision===undefined?[]:[revision];
 let write;
 if(b.type==='favorite'){
   if(b.generation!=='favorites-r296')return reply({ok:true,ignored:true});
   if(typeof b.active!=='boolean'||!Number.isSafeInteger(b.seq)||b.seq<1)return reply({ok:false},400);
   write=env.DB.prepare(`
     INSERT INTO community_favorites_r296 (client,song,active,seq)
     SELECT ?,?,?,?${guard || ' WHERE 1'}
     ON CONFLICT(client,song) DO UPDATE SET active=excluded.active,seq=excluded.seq
     WHERE excluded.seq>community_favorites_r296.seq
   `).bind(b.client,b.song,b.active?1:0,b.seq,...values);
 }else if(b.type==='quiz'){
   if(!['lyrics','audio','chord'].includes(b.kind)||typeof b.correct!=='boolean')return reply({ok:false},400);
   write=env.DB.prepare('INSERT OR IGNORE INTO community_answers (event,song,kind,correct) SELECT ?,?,?,?'+guard)
     .bind(b.event,b.song,b.kind,b.correct?1:0,...values);
 }else return reply({ok:false},400);
 if(revision===undefined)await write.run();
 else{
   const [state]=await env.DB.batch([
     env.DB.prepare('SELECT COALESCE(MAX(revision),0) AS revision FROM production_number_swaps'),
     write
   ]);
   if(state.results[0].revision!==revision)return reply({ok:false,error:'制作番号の変更を同期してください。'},409);
 }
 return reply({ok:true});
 }catch{return reply({ok:false,error:'集計を利用できません。Worker更新とDB設定を確認してください。'},503)}
}

let songSettingsReady;
async function ensureSongSettings(env){
 if(!songSettingsReady)songSettingsReady=(async()=>{
  const columns=(await env.DB.prepare('PRAGMA table_info(songs)').all()).results;
  for(const [name,definition] of [['intro_bars','INTEGER NOT NULL DEFAULT 0'],['intro_reviewed','INTEGER NOT NULL DEFAULT 0'],['is_chance_theme','INTEGER NOT NULL DEFAULT 0'],['is_other_theme','INTEGER NOT NULL DEFAULT 0'],['musical_key','TEXT'],['usage_years','TEXT'],['usage_years_research','TEXT'],['usage_years_completed','INTEGER NOT NULL DEFAULT 0'],['lyric_review','TEXT'],['tempo','INTEGER NOT NULL DEFAULT 170'],['is_generic','INTEGER NOT NULL DEFAULT 0'],['random_excluded','INTEGER NOT NULL DEFAULT 0'],['is_pitcher_song','INTEGER NOT NULL DEFAULT 0']]){
   if(!columns.some(c=>c.name===name))try{await env.DB.prepare('ALTER TABLE songs ADD COLUMN '+name+' '+definition).run()}catch(e){const now=(await env.DB.prepare('PRAGMA table_info(songs)').all()).results;if(!now.some(c=>c.name===name))throw e}
  }
  await env.DB.prepare('UPDATE songs SET tempo = 140 WHERE tempo = 150').run();
 })().catch(e=>{songSettingsReady=null;throw e});
 return songSettingsReady;
}


let accessCountsReady;
async function handleAccessCounts(request, env) {
  if (request.method !== "GET" && request.method !== "POST") {
    return json({ok: false}, 405);
  }
  accessCountsReady ??= env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS site_access_daily (
      day TEXT PRIMARY KEY,
      views INTEGER NOT NULL DEFAULT 0
    )
  `).run().catch(error => {
    accessCountsReady = null;
    throw error;
  });
  await accessCountsReady;

  const day = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (request.method === "POST") {
    await env.DB.prepare(`
      INSERT INTO site_access_daily (day, views) VALUES (?, 1)
      ON CONFLICT(day) DO UPDATE SET views = views + 1
    `).bind(day).run();
    if (new URL(request.url).searchParams.get("show") !== "1") {
      return new Response(null, {status: 204, headers: CORS_HEADERS});
    }
  }
  const counts = await env.DB.prepare(`
    SELECT COALESCE(SUM(CASE WHEN day = ? THEN views ELSE 0 END), 0) AS today,
           COALESCE(SUM(views), 0) AS total
    FROM site_access_daily
  `).bind(day).first();
  return json({ok: true, ...counts});
}

function creatorPasswordMissing() {
  return json({ok:false,error:'Cloudflare Workerに作成者用パスワードが設定されていません。'},503);
}

function creatorKey(secret) {
  return crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), {name:'HMAC', hash:'SHA-256'}, false, ['sign', 'verify']
  );
}

async function verifyCreator(request, secret) {
  const token = request.headers.get('Authorization')?.match(/^Bearer (\d+\.[a-f0-9-]{36})\.([A-Za-z0-9+/]{43}=)$/);
  if (!token || Number(token[1].split('.')[0]) <= Date.now()) return false;
  const signature = Uint8Array.from(atob(token[2]), char => char.charCodeAt(0));
  return crypto.subtle.verify('HMAC', await creatorKey(secret), signature, new TextEncoder().encode(token[1]));
}

const lyricSite = 'https://www.yakyu-ouen.net/';
const lyricTeams = [
  ['広島', 'carp'], ['阪神', 'tigers'], ['読売|巨人', 'giants'],
  ['中日', 'dragons'], ['ヤクルト', 'swallows'], ['横浜|DeNA', 'baystars'],
  ['楽天', 'eagles'], ['西武', 'lions'], ['ロッテ', 'marines'],
  ['日本ハム', 'fighters'], ['ソフトバンク', 'hawks'], ['オリックス', 'buffaloes']
];

async function searchWebLyrics(params, env) {
  const query = (params.get('q') || '').trim().slice(0, 100);
  if (!query) return json({error:'選手名が必要です。'}, 400);
  const normalize = value => value.normalize('NFKC').replace(/\s/g, '')
    .replace(/[ァ-ヶ]/g, char => String.fromCharCode(char.charCodeAt(0) - 96));
  const name = normalize(query);
  const search = lyricSite + '?s=' + encodeURIComponent(query);
  const team = params.get('team') || '';
  const slug = lyricTeams.find(([label]) => new RegExp(label).test(team))?.[1];
  const diagnostics = [];
  const links = new Map();

  async function parse(url, selector, onElement, onText) {
    try {
      const response = await fetch(url, {signal:AbortSignal.timeout(6500)});
      diagnostics.push({url,status:response.status});
      if (!response.ok) return;
      await new HTMLRewriter().on(selector, {element:onElement,text:onText})
        .transform(response).arrayBuffer();
    } catch (error) {
      diagnostics.push({url,error:error.message});
    }
  }

  async function collectLinks(url) {
    let anchor;
    await parse(url, 'a[href]', element => {
      const current = {href:element.getAttribute('href'), title:''};
      anchor = current;
      element.onEndTag(() => {
        anchor = null;
        const title = current.title.trim();
        if (!normalize(title).includes(name) || !title.includes('応援歌')) return;
        if (!URL.canParse(current.href, url)) return;
        const target = new URL(current.href, url);
        if (target.origin === new URL(lyricSite).origin && /^\/[\w-]+\/$/.test(target.pathname)) {
          links.set(target.origin + target.pathname, title);
        }
      });
    }, chunk => {
      if (anchor) anchor.title += chunk.text;
    });
  }

  const indexes = [search];
  if (slug) indexes.push(lyricSite + 'category/old/' + slug + '-old/');
  if (name === '野村謙二郎' || name === 'のむらけんじろう') {
    links.set(lyricSite + 'nomura-kenjiro/', '野村謙二郎選手 応援歌');
  }
  await Promise.all(indexes.map(collectLinks));

  const results = await Promise.all([...links].slice(0, 6).map(async ([url, title]) => {
    const rows = [];
    let current;
    await parse(url, 'article p, article h2, article h3, .entry-content p, .entry-content h2, .entry-content h3', element => {
      const row = {tag:element.tagName, text:''};
      rows.push(row);
      current = row;
      element.onEndTag(() => { if (current === row) current = null; });
    }, chunk => {
      if (current) current.text += chunk.text;
    });
    const lyrics = [];
    let inLyrics = false;
    for (const {tag, text} of rows) {
      const value = text.trim();
      if (tag === 'h2' || tag === 'h3') {
        inLyrics = /歌詞|在籍[：:]|使用歴/.test(value);
      } else if (value.length >= 8 && value.length <= 350
        && !/在籍|監督|経歴|寸評|応援歌まとめ|スポンサー|この記事|広告|関連記事|投稿日|コピー|シェア/.test(value)
        && inLyrics) {
        lyrics.push(value);
      }
    }
    return {title,url,lyrics:[...new Set(lyrics)].slice(0, 6)};
  }));
  if (env.YOUTUBE_API_KEY) {
    try {
      const u = new URL('https://www.googleapis.com/youtube/v3/search');
      u.search = new URLSearchParams({part:'snippet',type:'video',maxResults:'5',q:[query,team,'応援歌'].filter(Boolean).join(' '),key:env.YOUTUBE_API_KEY}).toString();
      const response = await fetch(u, {signal:AbortSignal.timeout(6500)});
      if (!response.ok) throw new Error('HTTP '+response.status);
      const data = await response.json();
      for (const item of data.items || []) {
        if (!/^[A-Za-z0-9_-]{11}$/.test(item.id?.videoId || '')) continue;
        results.push({title:'YouTube: '+item.snippet.title,url:'https://www.youtube.com/watch?v='+item.id.videoId,lyrics:[]});
      }
    } catch (error) { diagnostics.push({source:'YouTube',error:'YouTube検索に失敗しました'}); }
  } else { diagnostics.push({source:'YouTube',error:'YOUTUBE_API_KEY 未設定'}); }
  return json({
    results, diagnostics, searchUrl:search,
    partial:diagnostics.some(entry => entry.error || entry.status >= 400),
    build:'20261216-lyrics-youtube'
  });
}


async function swapProductionNumbers(request, db) {
  const body = await request.json().catch(() => null);
  const {id, from, to, recordsOnly} = body || {};
  if (![id, from, to].every(value => Number.isSafeInteger(value) && value > 0) || from === to
    || (recordsOnly !== undefined && typeof recordsOnly !== 'boolean')) {
    return json({ok:false,error:'異なる制作番号を指定してください。'},400);
  }

  const first = await db.prepare('SELECT id, player_name FROM songs WHERE id = ? AND production_number = ?')
    .bind(id, from).first();
  if (!first) return json({ok:false,error:'元の制作番号が変更されています。再読み込みしてください。'},409);
  const {results: matches} = await db.prepare(
    'SELECT id FROM songs WHERE player_name = ? AND production_number = ?'
  ).bind(first.player_name, to).all();
  if (matches.length !== 1) {
    return json({ok:false,error:'入れ替え先の曲を1件に特定できません。制作番号を確認してください。'},409);
  }

  const otherId = matches[0].id;
  const peak = await db.prepare('SELECT MAX(production_number) AS value FROM songs WHERE player_name = ?')
    .bind(first.player_name).first();
  const temporary = Number(peak?.value) + 1;
  if (!Number.isSafeInteger(temporary)) {
    return json({ok:false,error:'制作番号を入れ替えられませんでした。'},409);
  }

  await Promise.all([ensureCommunityStats(db), ensureProductionNumberSwaps(db)]);
  const operation = crypto.randomUUID();
  const name = first.player_name.normalize('NFKC').trim();
  const fromKey = name + '#' + from;
  const toKey = name + '#' + to;
  const swapGuard = 'EXISTS (SELECT 1 FROM production_number_swaps WHERE operation = ?)';
  const repairGuard = recordsOnly
    ? 'AND NOT EXISTS (SELECT 1 FROM production_number_swaps WHERE from_id IN (?, ?) AND to_id IN (?, ?))'
    : 'AND NOT EXISTS (SELECT 1 FROM songs WHERE player_name = ? AND production_number = ?)';
  const statements = [
    db.prepare(`
      INSERT INTO production_number_swaps (operation, name, from_number, to_number, from_id, to_id)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM songs WHERE id = ? AND player_name = ? AND production_number = ?)
        AND EXISTS (SELECT 1 FROM songs WHERE id = ? AND player_name = ? AND production_number = ?)
        AND (SELECT COUNT(*) FROM songs WHERE player_name = ? AND production_number IN (?, ?)) = 2
        ${repairGuard}
    `).bind(operation, name, from, to, recordsOnly ? otherId : id, recordsOnly ? id : otherId,
      id, first.player_name, from, otherId, first.player_name, to, first.player_name, from, to,
      ...(recordsOnly ? [id, otherId, id, otherId] : [first.player_name, temporary]))
  ];
  if (!recordsOnly) {
    statements.push(
      db.prepare('UPDATE songs SET production_number = ? WHERE id = ? AND ' + swapGuard).bind(temporary, id, operation),
      db.prepare('UPDATE songs SET production_number = ? WHERE id = ? AND ' + swapGuard).bind(from, otherId, operation),
      db.prepare('UPDATE songs SET production_number = ? WHERE id = ? AND ' + swapGuard).bind(to, id, operation)
    );
  }
  // A temporary key avoids collisions with the (client, song) primary key.
  const temporaryKey = 'production-number-swap:' + operation;
  for (const [before, after] of [[fromKey, temporaryKey], [toKey, fromKey], [temporaryKey, toKey]]) {
    statements.push(db.prepare('UPDATE community_favorites_r296 SET song = ? WHERE song = ? AND ' + swapGuard)
      .bind(after, before, operation));
  }
  statements.push(db.prepare(`
    UPDATE community_answers SET song = CASE song WHEN ? THEN ? ELSE ? END
    WHERE song IN (?, ?) AND ${swapGuard}
  `).bind(fromKey, toKey, fromKey, fromKey, toKey, operation));

  const [result] = await db.batch(statements);
  if (result.meta.changes !== 1) {
    return json({ok:false,error:recordsOnly
      ? 'この組み合わせは記録の反映履歴があるか、制作番号が変更されています。'
      : '制作番号が変更されています。再読み込みして確認してください。'},409);
  }
  return json({ok:true,otherId,swapRevision:result.meta.last_row_id});
}


async function handleNumberHistory(request, db, publicTeam = null) {
 await db.prepare(`CREATE TABLE IF NOT EXISTS uniform_number_changes (
   team TEXT NOT NULL, player TEXT NOT NULL, year INTEGER NOT NULL,
   previous TEXT NOT NULL, next TEXT NOT NULL, PRIMARY KEY (team, player, year)
 )`).run();
 if (request.method === 'POST') {
  const change = await request.json().catch(() => null);
  const validText = value => typeof value === 'string' && value.trim() && value.length <= 120;
  const validNumber = value => typeof value === 'string' && /^\d{1,3}$/.test(value);
  if (!change || !validText(change.team) || !validText(change.player) ||
      !Number.isInteger(change.year) || change.year < 1936 || change.year > 2100 ||
      !validNumber(change.previous) || !validNumber(change.next) || change.previous === change.next) {
   return json({ok:false,error:'球団、選手、変更年、変更前後の背番号を確認してください。'},400);
  }
  const {team,player,year,previous,next}=change;
  const known=await db.prepare('SELECT 1 FROM songs WHERE team=? AND player_name=? UNION ALL SELECT 1 FROM uniform_number_changes WHERE team=? AND player=? LIMIT 1')
   .bind(team,player,team,player).first();
  if(!known)return json({ok:false,error:'指定した球団に登録されている選手を選んでください。'},400);
  const result=await db.prepare(`INSERT INTO uniform_number_changes (team,player,year,previous,next)
   SELECT ?,?,?,?,?
   WHERE COALESCE((SELECT next FROM uniform_number_changes WHERE team=? AND player=? AND year<? ORDER BY year DESC LIMIT 1),?)=?
     AND COALESCE((SELECT previous FROM uniform_number_changes WHERE team=? AND player=? AND year>? ORDER BY year ASC LIMIT 1),?)=?
   ON CONFLICT(team,player,year) DO UPDATE SET previous=excluded.previous,next=excluded.next
  `).bind(team,player,year,previous,next,team,player,year,previous,previous,team,player,year,next,next).run();
  if(!result.meta?.changes)return json({ok:false,error:'前後の変更履歴と背番号がつながりません。変更前後の背番号を確認してください。'},409);
 }
 const query='SELECT player,year,previous,next FROM uniform_number_changes';
 if(publicTeam){
  const {results}=await db.prepare(query+' WHERE team=? ORDER BY player,year').bind(publicTeam).all();
  return json({ok:true,history:results});
 }
 const {results}=await db.prepare('SELECT team,player,year,previous,next FROM uniform_number_changes ORDER BY team,player,year DESC').all();
 return json({ok:true,history:results});
}

async function handleFavoriteSync(request, db) {
  const token = (request.headers.get('Authorization') || '').match(/^Bearer ([a-f0-9]{32})$/)?.[1];
  if (!token) return json({error:'共有IDを確認してください。'}, 400);

  const raw = await request.text();
  if (raw.length > 300000) return json({error:'一度に送信できる件数を超えました。'}, 413);
  const body = JSON.parse(raw);
  const {action, device, sequence, operations} = body || {};
  if (!['create', 'read', 'update'].includes(action)) return json({error:'操作を確認してください。'}, 400);
  if (action === 'update' && (
    !/^[a-f0-9]{32}$/.test(device) || !Number.isSafeInteger(sequence) || sequence < 1 ||
    !Array.isArray(operations) || operations.length > 200 ||
    operations.some(op => !op || typeof op.key !== 'string' || op.key.length > 180 ||
      (op.song !== null && !validFavoriteSyncSong(op.song, op.key)))
  )) return json({error:'同期データの形式を確認してください。'}, 400);

  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  const id = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  await db.prepare(`CREATE TABLE IF NOT EXISTS favorite_sync_groups (
    id TEXT PRIMARY KEY, revision INTEGER NOT NULL, data TEXT NOT NULL
  )`).run();
  if (action === 'create') {
    await db.prepare('INSERT OR IGNORE INTO favorite_sync_groups VALUES (?, 0, ?)')
      .bind(id, JSON.stringify({songs:[], devices:{}})).run();
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await db.prepare('SELECT revision, data FROM favorite_sync_groups WHERE id = ?').bind(id).first();
    if (!row) return json({error:'共有IDが見つかりません。'}, 404);
    const state = JSON.parse(row.data);
    if (action !== 'update' || (state.devices[device] || 0) >= sequence) {
      return json({songs:state.songs});
    }

    const songs = new Map(state.songs.map(song => [favoriteSyncKey(song), song]));
    for (const {key, song, seed} of operations) {
      if (song === null) songs.delete(key);
      else if (!seed || !songs.has(key)) songs.set(key, song);
    }
    state.devices[device] = sequence;
    state.songs = [...songs.values()];
    const result = await db.prepare('UPDATE favorite_sync_groups SET revision = revision + 1, data = ? WHERE id = ? AND revision = ?')
      .bind(JSON.stringify(state), id, row.revision).run();
    if (result.meta.changes === 1) return json({songs:state.songs});
  }
  return json({error:'別の端末が同期中です。自動で再試行します。'}, 409);
}

function favoriteSyncKey(song) {
  return song.name.normalize('NFKC').trim() + '#' + song.productionNumber;
}

function validFavoriteSyncSong(song, key) {
  return song && typeof song.name === 'string' && !!song.name.trim() && song.name.length <= 140 &&
    typeof song.productionNumber === 'string' && /^\d{1,10}$/.test(song.productionNumber) &&
    typeof song.team === 'string' && song.team.length <= 100 &&
    typeof song.reading === 'string' && song.reading.length <= 140 &&
    (song.id === null || Number.isSafeInteger(song.id)) && favoriteSyncKey(song) === key;
}

async function handleSongFeedback(request, env) {
  const method = request.method;
  if (!['GET','POST','PUT'].includes(method)) return json({ok:false},405);
  if (method !== 'POST') {
    if (!env.LYRIC_REVIEW_PASSWORD) return creatorPasswordMissing();
    if (!await verifyCreator(request, env.LYRIC_REVIEW_PASSWORD)) return json({ok:false,error:'作成者認証が必要です。'},401);
  }
  const db = env.DB;
  await db.prepare(`CREATE TABLE IF NOT EXISTS song_feedback (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, number TEXT NOT NULL,
    category TEXT NOT NULL, details TEXT NOT NULL, created INTEGER NOT NULL,
    resolved INTEGER NOT NULL DEFAULT 0
  )`).run();
  if (method === 'GET') {
    const {results} = await db.prepare('SELECT id,name,number,category,details,created FROM song_feedback WHERE resolved=0 ORDER BY created DESC LIMIT 200').all();
    return json({ok:true,entries:results});
  }
  const raw = await request.text();
  if (raw.length > 5000) return json({ok:false,error:'入力内容が長すぎます。'},413);
  let body;
  try {body = JSON.parse(raw)} catch {return json({ok:false,error:'入力内容を確認してください。'},400)}
  if (method === 'PUT') {
    if (!/^[a-f0-9-]{36}$/.test(body?.id || '')) return json({ok:false,error:'報告番号が無効です。'},400);
    await db.prepare('UPDATE song_feedback SET resolved=1 WHERE id=?').bind(body.id).run();
    return json({ok:true});
  }
  const {name, number, category, details} = body || {};
  if (typeof name !== 'string' || !name.trim() || name.length > 140 ||
      !/^\d{1,10}$/.test(number) || !['lyrics','melody','chords','other','request'].includes(category) ||
      typeof details !== 'string' || details.length > 1000 ||
      (['other','request'].includes(category) && !details.trim())) {
    return json({ok:false,error:'報告内容を確認してください。'},400);
  }
  await db.prepare('INSERT INTO song_feedback (id,name,number,category,details,created) VALUES (?,?,?,?,?,?)')
    .bind(crypto.randomUUID(),name.trim(),String(number),category,details.trim(),Date.now()).run();
  return json({ok:true});
}

const syncedPreferenceKeys = new Set([
    'ouenkaPlaylistsV1','ouenkaSongbookV1','ouenkaTitlebarV1','ouenkaSiteThemeV1',
    'ouenka_team_palettes_v1','ouenka_team_gradient_widths_v1','ouenkaNakajimaMode',
    'ouenkaBaseSavedMedleysV1','ouenkaBaseSavedLineupsV1','ouenkaToolbar20261215:1-9',
    'ouenkaToolbar20261215:medley','ouenkaThemeFavoritesV1','ouenkaThemeRandomSourceV1','ouenkaBaseTeamOrderV1'
  ]);

async function handlePreferencesSync(request, db) {
  const token = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{32})$/)?.[1];
  if (!token) return json({error:'共有IDを確認してください。'},400);
  const raw = await request.text();
  if (raw.length > 600000) return json({error:'同期データが大きすぎます。'},413);
  let body;
  try {body=JSON.parse(raw)} catch {return json({error:'同期データの形式が不正です。'},400)}
  const patch = Object.entries(body?.patch || {});
  if (patch.some(([key,value])=>!syncedPreferenceKeys.has(key) || value!==null && typeof value!=='string')) {
    return json({error:'同期データの形式が不正です。'},400);
  }
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  const id = Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
  const group = await db.prepare('SELECT id FROM favorite_sync_groups WHERE id=?').bind(id).first();
  if (!group) return json({error:'共有IDが見つかりません。'},404);
  await db.prepare('CREATE TABLE IF NOT EXISTS synced_preferences (group_id TEXT NOT NULL, setting TEXT NOT NULL, value TEXT, PRIMARY KEY(group_id,setting))').run();
  if (patch.length) {
    const conflict = body.seed ? 'DO NOTHING' : 'DO UPDATE SET value=excluded.value';
    await db.batch(patch.map(([key,value])=>db.prepare('INSERT INTO synced_preferences VALUES (?,?,?) ON CONFLICT(group_id,setting) '+conflict).bind(id,key,value)));
  }
  const {results} = await db.prepare('SELECT setting,value FROM synced_preferences WHERE group_id=?').bind(id).all();
  return json({values:Object.fromEntries(results.map(row=>[row.setting,row.value]))});
}

async function handleTeamEditions(request, env) {
  const {searchParams} = new URL(request.url);
  const kind = searchParams.get('kind'), year = Number(searchParams.get('year'));
  if (!['japan','allstar'].includes(kind) || !Number.isInteger(year) || year < 1950 || year > 2200) {
    return json({ok:false,error:'大会と年度を確認してください。'},400);
  }
  if (!['GET','PUT'].includes(request.method)) return json({ok:false},405);
  if (request.method === 'PUT' && (!env.LYRIC_REVIEW_PASSWORD || !await verifyCreator(request,env.LYRIC_REVIEW_PASSWORD))) {
    return json({ok:false,error:'作成者認証が必要です。'},401);
  }
  const db = env.DB;
  await db.prepare('CREATE TABLE IF NOT EXISTS team_editions (kind TEXT NOT NULL, year INTEGER NOT NULL, ids TEXT NOT NULL, PRIMARY KEY(kind,year))').run();
  if (request.method === 'GET') {
    const row = await db.prepare('SELECT ids FROM team_editions WHERE kind=? AND year=?').bind(kind,year).first();
    return json({ok:true,ids:row?JSON.parse(row.ids):[]});
  }
  const raw=await request.text();
  if(raw.length>24000)return json({ok:false,error:'登録件数が多すぎます。'},413);
  let body;
  try {body=JSON.parse(raw)} catch {return json({ok:false},400)}
  if (!Array.isArray(body?.ids)||body.ids.length>500||body.ids.some(id=>!Number.isSafeInteger(id)||id<1)) {
    return json({ok:false,error:'登録曲を確認してください。'},400);
  }
  await db.prepare('INSERT INTO team_editions VALUES (?,?,?) ON CONFLICT(kind,year) DO UPDATE SET ids=excluded.ids')
    .bind(kind,year,JSON.stringify([...new Set(body.ids)])).run();
  return json({ok:true});
}

function parseNpbRoster(html) {
  const stamp=html.match(/<h4[^>]*>\s*(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日の出場選手登録/);
  const heading=/<h4[^>]*>\s*出場選手一覧\s*<\/h4>/.exec(html);
  if(!stamp||!heading)return null;
  const date=[stamp[1],stamp[2].padStart(2,'0'),stamp[3].padStart(2,'0')].join('-');
  const text=value=>value.replace(/<[^>]+>/g,'').replace(/&#(\d+);/g,(entity,n)=>{
    const code=Number(n);return code<=0x10ffff?String.fromCodePoint(code):entity;
  }).replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim();
  const groups=html.slice(heading.index+heading[0].length).split(/<h5\b[^>]*>/i).slice(1);
  const players=[];
  for(const group of groups){
    const title=group.match(/^([\s\S]*?)<\/h5>/i);
    const table=group.match(/<table\b[^>]*>([\s\S]*?)<\/table>/i);
    if(!title||!table)continue;
    const team=text(title[1]);
    for(const row of table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
      const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell=>text(cell[1]));
      if(cells.length!==3||!/^(投手|捕手|内野手|外野手)$/.test(cells[0])||!/^\d{1,3}$/.test(cells[1])||!cells[2])continue;
      players.push({team,position:cells[0],number:cells[1],name:cells[2]});
    }
  }
  return players.length?{date,players}:null;
}

async function handleNpbRoster(request) {
  const date=new URL(request.url).searchParams.get('date')||'';
  if(date&&(!/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(date)||
      !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)){
    return json({ok:false,error:'日付を確認してください。'},400);
  }
  const base='https://npb.jp/announcement/roster/';
  const source=date?base+'roster_'+date.slice(5).replace('-','')+'.html':base;
  try{
    const upstream=await fetch(source,{signal:AbortSignal.timeout(15000),redirect:'error',cf:{cacheTtl:600}});
    if(upstream.status===404)return json({ok:false,error:'指定日の一軍登録一覧は公表されていません。'},404);
    if(!upstream.ok)throw Error();
    const parsed=parseNpbRoster(await upstream.text());
    if(!parsed||date&&parsed.date!==date)return json({ok:false,error:'指定日の公式登録一覧を確認できませんでした。NPBで公表済みの日付を選んでください。'},404);
    return json({ok:true,...parsed,source});
  }catch{return json({ok:false,error:'NPBの登録一覧を取得できませんでした。時間をおいて再度お試しください。'},502)}
}
