# 🗂️ Personal Wallet v2.8-public — Project Index

สารบัญโครงสร้างไฟล์ หน้าที่การทำงาน ฟังก์ชันหลัก และฐานข้อมูลในเครื่อง สำหรับใช้อ้างอิงและเลือกอัปโหลดเฉพาะไฟล์ที่เกี่ยวข้องเมื่อต้องการแก้ไข

---

## 1. โครงสร้างไฟล์ทั้งหมด (File Directory)

| ชื่อไฟล์ | หน้าที่หลัก | แก้ไขเมื่อต้องการ... |
| :--- | :--- | :--- |
| **`index.html`** | โครงสร้างหน้าเว็บ 6 แท็บ และ Modal ทั้งหมด | เพิ่ม/ลบแท็บ, แก้ไขฟอร์มกรอกข้อมูล, เพิ่ม Modal ใหม่, เปลี่ยนข้อความ/ป้ายชื่อบนหน้าจอ |
| **`app.js`** | ลอจิกหลักทั้งหมดแบ่งเป็น 11 ส่วน (Storage, คำนวณยอด, เสียงพูด, กราฟ SVG, AI Summary) | แก้สูตรคำนวณ, เพิ่มฟีเจอร์ใหม่, แก้บั๊กการทำงาน, ปรับรูปแบบข้อความสรุป AI |
| **`style.css`** | ธีม Dark Mode, Layout มือถือ, สไตล์กราฟ SVG และ Animation | ปรับสี, ขนาดตัวอักษร, ระยะห่าง, การจัดวางบนมือถือ/แท็บเล็ต |
| **`config.js`** | ค่าตั้งต้น (Seed Data) เมื่อเปิดใช้ครั้งแรกหรือกดรีเซ็ต | แก้ยอดตั้งต้นบัญชี, รายการผ่อนเริ่มต้น, รายการบิลประจำเริ่มต้น, เลขเวอร์ชันใน Config |
| **`sw.js`** | Service Worker จัดการ Cache สำหรับใช้งาน Offline 100% | อัปเดตชื่อ `CACHE_NAME` ทุกครั้งที่มีการแก้ไขโค้ดเพื่อให้เบราว์เซอร์โหลดไฟล์ใหม่ |
| **`manifest.json`** | ตั้งค่า PWA (Progressive Web App) สำหรับติดตั้งลงหน้าจอมือถือ | เปลี่ยนชื่อแอปบนหน้าจอโฮม, สี Theme, หรือไอคอนแอป |
| **`icon-192.png` / `icon-512.png`** | ไอคอนแอปขนาด 192x192 และ 512x512 px | เปลี่ยนรูปไอคอนแอป |
| **`UI_MAP.md`** | แผนผังตำแหน่ง Element, ID, Modal และหน้าจอทั้งหมด | ค้นหา ID ของปุ่ม ฟอร์ม หรือจุดแสดงผลบนหน้าจออย่างรวดเร็ว |
| **`KNOWN_ISSUES.md`** | บันทึกบั๊กที่เคยพบ จุดเสี่ยง และข้อควรระวัง | ตรวจสอบข้อจำกัดหรือจุดต้องระวังก่อนแก้โค้ด |

---

## 2. แผนผังการทำงานใน `app.js` (Sections 1–11)

1. **Section 1: Storage & IndexedDB Mirror Layer**
   - `STORAGE_KEYS`, `safeStorageGet/Set`, `safeJSON`, `mirrorToIndexedDB`, `restoreFromIndexedDBIfNeeded`
2. **Section 2: Default Categories & Voice Keywords**
   - `DEFAULT_CATEGORY_GROUPS`: หมวดหมู่เริ่มต้นและคำศัพท์จับคู่เสียงพูด (`expense`, `income`, `transfer`, `investment`)
3. **Section 3: Application State & Seed Initialization**
   - ตัวแปร Global State (`transactions`, `accounts`, `investState`, `installments`, `recurringBills`, `categoryGroups`, `fixedMonthlyReserve`, `quickShortcuts`, `uiPreferences`)
   - `seedInitialDataIfFirstRun()`, `loadAllStateFromStorage()`
4. **Section 4: Installment & Multi-Frequency Recurring Bill Calculations**
   - `calcInstallmentMetrics(plan)`, `payNextInstallment(planId)`
   - `getRecurringFrequency(bill)`, `computeNextDueDateForFrequency()`, `advanceRecurringNextDueDate(bill)`, `calcRecurringRemainingInfo(bill, refDate)`, `getCurrentMonthDueRecurringBills()`, `payRecurringBill(billId)`
5. **Section 5: Account & Portfolio Balance Calculations**
   - `accountBalance(acc)`, `totalLiquidCashBalance()`, `getInvestmentGroupBalance()`, `totalInvestmentPortfolio()`
6. **Section 6: Voice Recognition (Thai Date, Amount & Category Extraction)**
   - `parseSpokenDate()`, `extractSpokenAmount()`, `processSpokenCommand()`, `startVoice()`
7. **Section 7 / 7B / 7C: Calculator, History Manager & AI Clipboard Summary**
   - **7:** `addItem()`, `deleteTransaction()`, `addInvestment()`
   - **7B:** `openAllHistoryModal()`, `renderAllHistoryModal()`, `openTransactionEditor()`, `saveTransactionEdit()`
   - **7C:** `buildDynamicFinancialSummaryText()` (รวมยอดยกยอดจากเดือนก่อนในหัวข้อ 2), `copyFinancialSummaryForAI()`
8. **Section 8 / 8B: Rendering & Offline SVG Analytics Dashboard**
   - **8:** `renderDueAlerts()`, `renderRecentHistory()`, `renderSummary()`, `renderInvestments()`, `renderAssets()`, `renderBottomBar()`, `renderCalendar()`
   - **8B:** `renderAnalyticsDashboard()`
9. **Section 9: Editors & Quick 3-Buttons Drawer**
   - `onRecurringFrequencyChange()`, `syncRecurringNextDueFromSchedule()`, `openRecurringEditor()`, `saveRecurringBill()`
   - จัดการบัญชี, กองทุน, สัญญาผ่อน, โอนเงิน และปุ่มลัด 3 ปุ่ม
10. **Section 10: Backup (JSON / CSV), Restore & Settings**
    - `downloadBackupJSON()`, `downloadTransactionsCSV()`, `handleRestoreFile()`, จัดการ Keyword เสียงพูด
11. **Section 11: Navigation & Boot Sequence**
    - `switchTab(tab)`, `refreshEverything()`, `bootApp()`

---

## 3. โครงสร้างฐานข้อมูลในเครื่อง (Data Schema)

- **`pw_v2_transactions`**: `Array<{ id, date, time, type, category, accountId?, fromAccountId?, toAccountId?, amount, note }>`
- **`pw_v2_accounts`**: `Array<{ id, name, type, opening, hiddenTxKeys: string[] }>`
- **`pw_v2_invest_state`**: `Record<assetName, { base: number, hiddenKeys: string[] }>`
- **`pw_v2_installments`**: `Array<{ id, name, totalInstallments, paidCount, regularAmount, lastAmount, dueDay, nextDueDate, note }>`
- **`pw_v2_recurring_bills`**: `Array<{ id, name, frequency: 'daily'|'weekly'|'monthly', amount, dueDay, weekday, nextDueDate, txType, category, note, lastPaidDate? }>`
- **`pw_v2_categories`**: `Record<'expense'|'income'|'transfer'|'investment', Array<{ name, keywords: string[] }>>`
- **`pw_v2_fixed_reserve`**: `string`
- **`pw_v2_quick_shortcuts`**: `Record<'expense'|'income'|'transfer', Array<{ id, label, fromAccountId, toAccountId, category, amount, note }>>`
- **`pw_v2_ui_preferences`**: `{ showQuickShortcuts: boolean, recentCount: number, collapsed: Record<string, boolean> }`
