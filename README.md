# ShadowFlow — 科學化 YouTube Shadowing 英文學習網站（GitHub Pages PWA）

專為「道地英語口說內化」與手機單手學習設計的靜態 PWA 網站，支援免費部署在 **GitHub Pages（HTTPS）**，手機打開即可使用麥克風錄音跟讀並「加入主畫面」。

## 3 步驟部署到 GitHub Pages（免費 HTTPS，手機隨時學！）

### 方法 A：透過指令推送（推薦）
1. 在 GitHub 網頁右上角點 `+` → **New repository**，取名 `shadowflow-english`（設 Public 即可免費使用 GitHub Pages）。
2. 在 Mac 終端機執行：
   ```bash
   cd /Users/jasmine/.gemini/antigravity/scratch/shadowflow-english
   git remote add origin https://github.com/<你的GitHub帳號>/shadowflow-english.git
   git branch -M main
   git push -u origin main
   ```
3. 回到 GitHub Repo 頁面 → **Settings** → 左側 **Pages**：
   - **Source**：`Deploy from a branch`
   - **Branch**：選 `main`，資料夾選 **`/docs`** → 點 **Save**
   - 約 1 分鐘後即可獲得你的專屬 HTTPS 網址：`https://<你的GitHub帳號>.github.io/shadowflow-english/`

### 方法 B：免指令直接用 GitHub 網頁上傳
1. 在 GitHub 建立新 Repo（`shadowflow-english`）。
2. 點 **uploading an existing file**，把 `docs/` 資料夾裡的所有檔案（`index.html`、`styles.css`、`app.js`、`engine.js`、`seed_data.js`、`manifest.json`、`.nojekyll`）拖進去並點 **Commit changes**。
3. 到 **Settings → Pages**，Branch 選 `main`、資料夾選 **`/ (root)`** → 點 **Save** 即可上線！

## 核心功能亮點
1. **六大主題精選課**：日常與生活、旅遊與文化、經濟與商業、科學與健康、科技與創新、觀點與訪談（內建真實 YouTube 精準時間軸、雙語翻譯、連音標註與道地語塊）。
2. **四階段科學跟讀室**：盲聽抓大意 → 道地語塊與連音解構 → 分句 A-B 循環 / 變速（0.75x–1.15x）/ 麥克風錄音波形對比與跟讀準確率評分 → 遮字跟讀與情境造句改寫。
3. **SM-2 間隔重複系統（SRS）與六大主題吸收儀表板**：原音聽寫填空、中式翻道地、微情境造句三種測驗，追蹤真正吸收率。
4. **自訂匯入任意 YouTube 影片**：貼上 YouTube 連結與逐字稿即可成課；在「設定」填入免費 Gemini API Key 可解鎖瀏覽器直連 AI 拆解與精細口說改寫。
5. **（選用）本機 Python 版**：若想在本機透過 Python 自動抓字幕，也可執行 `./start.sh`。
