# 上線檢查（Claude 自己做）

像訪客一樣打開正式網站，不登入、不送出任何表格，幾分鐘內回覆「是／否」和截圖。
只在分支 `claude/live-check` 跑。推送到這個分支就會跑一次，不會部署任何網站，也不用合併。

## 怎樣用

1. 改 `request.json`：`sites` 填 `practice`、`practice-home`（手機首頁先見序章、頁首一行、通知位置）、`practice-more`（督導頁有沒有外洩、作答儲存、書目連結）、`public`（主站、人間燈火和求助卡、PsyPick、Oakland）、`lamplight`（人間燈火故事、小鎮、研究區逐步玩一次；填了 `previewRef` 就查那個分支，否則查正式網站），`toolbox`（臨床工具箱：計算例子、家庭圖、入口連結），`psypick`（會議、親子、賞金獵人有沒有把過期的當作未舉行，每頁載不載入得到；填了 `previewRef` 就查那個分支），`library`（書庫：收起的九冊打不開，其餘四本正常），`note` 寫這次為甚麼查。
- `front`: 主站首頁五段、給專業人員、PsyPick 本週三則：開着動效看每段是否清楚、即時支援按下到電話、表單、舊連結、三星期後不再叫「本週」。
2. 新的功能要查，就在 `sites/` 對應的檔加一項；每項附一個 `broken`（故意弄壞的樣子），檢查要捉得到。
3. 要看未上線的分支，`sites` 加 `preview`，`previewRef` 填分支名。
4. 提交、推送到 `claude/live-check`。
5. 等 Actions「Live check」跑完，再取結果：

   ```
   git fetch origin refs/live-check/latest && git show FETCH_HEAD:result.md
   ```

   截圖在同一處的 `*.png`。

## 規矩

- 三種結果：PASS、FAIL、UNKNOWN（讀不到）。UNKNOWN 不可以寫成通過。
- 這是公開的程式庫：不放密碼、學生資料、私人網址，測試答案全部虛構。
- 查上線前，先確認正式網站已經是新版本：看該提交的建置檢查是否成功，再對「practice 版本」一行的檔名有沒有變。

## 它看不到的

真 iPhone 和 Safari、聲音、登入信、要登入的頁（督導頁、待批改頁）、文字好不好讀。這些照舊由人或 Muse 查。
