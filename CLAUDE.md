## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## 作業の前に使う4つの道具(しょーまさんの指示)

- Ponytail と Agent Skills は `.claude/settings.json` のプラグインとして有効にしてある(Ponytail=書きすぎを止める、Agent Skills=作業の手順書)。
- Graphify:コードについて調べるときは、まず `graphify query "<質問>"`。コードを変えたら `graphify update .` で地図を更新する(統計データの大きなファイルは `.graphifyignore` で外している)。
- Context7:ライブラリの使い方は、作る前に公式の最新の説明を `NODE_USE_ENV_PROXY=1 npx ctx7@latest library|docs ...` で確かめる(このクラウド環境では Node にプロキシを使わせる指定が要る)。「Monthly quota exceeded」と出たら、鍵がない・無料枠切れなので、そのことを伝え、学習済みの知識で黙って代用しない。
