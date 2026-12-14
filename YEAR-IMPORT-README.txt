使用年度設定（2026-12-15）
GitHub PagesのファイルとCloudflare Workerのworker.jsを更新してください。
Workerは既存songsテーブルにusage_years_research列を自動追加します。既存の年度・完了フラグは維持します。
設定→管理者用設定→使用年度設定→全曲の調査用JSON出力。音源は含みません。
調査結果形式: {"schema":"ouenka-usage-years-result-v1","rows":[{"id":1,"player_name":"選手名","team":"球団","production_number":1,"lyrics":"登録済み歌詞そのまま","years":[2024,2025],"confidence":"有力","sources":[{"title":"資料名","url":"https://example.com/"}],"notes":"補足"}]}
上記は形式例であり実際の調査データではありません。未確認年度は推測で補完しないでください。
取り込み→仮登録→一括保存→本人確認→一括保存。確認済みの曲は取り込み対象外です。
取り消しは保存前のみ対応。保存済みの変更は手動修正してください。
