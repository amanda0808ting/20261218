// ==========================================
// 小豬勇者回家記 (不卡 Loading 穩定版 sketch.js)
// 改寫重點：移除 preload() 強制阻塞，改為安全載入 CSV + 內建題庫備援
// ==========================================

// --- 全域變數宣告 ---
let selectedQuestions = []; // 本局抽出的 3 道題目
let csvPool = [];           // 從 questions.csv 成功解析出的題庫

// 內建備用題庫（當尚未讀到 CSV 或 CSV 讀不到時立刻使用）
const BUILTIN_QUESTIONS = [
  { question: '3 + 5 等於多少？', optA: '6', optB: '8', optC: '9', answer: 'B' },
  { question: '太陽每天從哪裡升起？', optA: '東邊', optB: '西邊', optC: '北邊', answer: 'A' },
  { question: '過馬路看到紅燈應該怎麼做？', optA: '跑過去', optB: '停下來等', optC: '閉眼睛走', answer: 'B' },
  { question: '10 減去 4 等於多少？', optA: '5', optB: '6', optC: '7', answer: 'B' },
  { question: '下雨天出門要帶什麼比較不會淋濕？', optA: '雨傘', optB: '墨鏡', optC: '球拍', answer: 'A' },
  { question: '一年總共有幾個月？', optA: '10 個月', optB: '12 個月', optC: '14 個月', answer: 'B' },
  { question: '哪一種動物會「汪汪」叫？', optA: '小貓', optB: '小鴨', optC: '小狗', answer: 'C' },
  { question: '睡覺前要記得做什麼事才能保護牙齒？', optA: '吃糖果', optB: '刷牙', optC: '喝汽水', answer: 'B' }
];

let gameState = 'TITLE';      // 遊戲狀態：'TITLE'、'PLAY'、'QUIZ'、'END'
let worldX = 120;             // 小豬在世界中的 X 座標
const WORLD_WIDTH = 2800;     // 關卡總長度
const GROUND_RATIO = 0.78;    // 地板高度比例

let pigSpeed = 5;             // 小豬移動速度
let pigFacing = 1;            // 小豬面向：1 為右，-1 為左
let pigBounce = 0;            // 走路彈跳計數器

let wolfX = -180;             // 大野狼 X 座標
let wolfSpeed = 1.65;         // 大野狼追趕速度

let guards = [];              // 三位小狗關主
let activeGuardIndex = -1;    // 目前出題的關主索引
let score = 0;                // 答對題數
let optionButtons = [];       // 選項按鈕範圍

let fireworks = [];           // 煙火粒子陣列
let lightningTimer = 0;       // 閃電計時器
let feedbackText = '';        // 答題回饋文字
let feedbackTimer = 0;        // 回饋文字顯示時間
let questionSourceText = '使用內建題庫中'; // 題庫來源說明

// 初始化畫布與遊戲（不靠 preload 卡住畫面）
function setup() {
  createCanvas(windowWidth, windowHeight); // 建立畫布
  textFont('Microsoft JhengHei, sans-serif'); // 設定中文字體

  initGame(); // 先用現有題庫完成初始化，確保立刻可玩
  loadExternalCSVAsync(); // 背景非同步嘗試讀取 questions.csv
}

// 視窗大小改變時自動調整畫布
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

// 非同步讀取 questions.csv，成功後更新題庫，失敗也不會卡住畫面
function loadExternalCSVAsync() {
  loadTable(
    'questions.csv',
    'csv',
    'header',
    (table) => {
      let parsed = [];
      for (let i = 0; i < table.getRowCount(); i++) {
        let row = table.getRow(i);
        let q = (row.getString('question') || '').trim();
        let a = (row.getString('optA') || '').trim();
        let b = (row.getString('optB') || '').trim();
        let c = (row.getString('optC') || '').trim();
        let ans = (row.getString('answer') || '').trim().toUpperCase();

        // 只收錄欄位齊全且答案為 A/B/C 的有效題目
        if (q && a && b && c && ['A', 'B', 'C'].includes(ans)) {
          parsed.push({ question: q, optA: a, optB: b, optC: c, answer: ans });
        }
      }

      if (parsed.length > 0) {
        csvPool = parsed;
        questionSourceText = `已載入 questions.csv（共 ${parsed.length} 題）`;
        // 若目前還在開始畫面，重新抽題讓玩家直接用到 CSV 題目
        if (gameState === 'TITLE') {
          pickRandomQuestions(3);
        }
      } else {
        questionSourceText = 'questions.csv 無有效題目，改用內建題庫';
      }
    },
    () => {
      questionSourceText = '找不到或無法讀取 questions.csv，目前使用內建題庫';
    }
  );
}

// 初始化或重新開始遊戲
function initGame() {
  worldX = 120;          // 小豬起點
  wolfX = -180;          // 大野狼起點
  score = 0;             // 答對題數歸零
  activeGuardIndex = -1; // 清空當前關主
  fireworks = [];        // 清空煙火
  lightningTimer = 0;    // 清空閃電
  feedbackTimer = 0;     // 清空提示文字

  pickRandomQuestions(3); // 隨機抽出 3 題

  // 設定三位小狗關主
  guards = [
    { x: 750,  name: '柴犬隊長', color: '#E09F3E', cleared: false, movedAside: false },
    { x: 1450, name: '哈士奇衛兵', color: '#8D99AE', cleared: false, movedAside: false },
    { x: 2150, name: '貴賓法師', color: '#F2CC8F', cleared: false, movedAside: false }
  ];
}

// 從可用題庫隨機抽出 count 題
function pickRandomQuestions(count) {
  selectedQuestions = [];
  let sourcePool = csvPool.length > 0 ? csvPool : BUILTIN_QUESTIONS;

  let indices = [];
  for (let i = 0; i < sourcePool.length; i++) {
    indices.push(i);
  }
  shuffle(indices, true);

  let take = min(count, indices.length);
  for (let i = 0; i < take; i++) {
    selectedQuestions.push(sourcePool[indices[i]]);
  }
}

// 主繪圖迴圈
function draw() {
  let groundY = height * GROUND_RATIO;
  let progress = constrain(worldX / WORLD_WIDTH, 0, 1);

  // 1. 早上 -> 黃昏 -> 夜晚背景
  drawSkyAndEnvironment(progress, groundY);

  // 2. 攝影機跟隨小豬
  let camX = constrain(worldX - width * 0.35, 0, max(0, WORLD_WIDTH - width + 250));
  push();
  translate(-camX, 0);

  drawWorldObjects(groundY);

  for (let i = 0; i < guards.length; i++) {
    drawDogGuard(guards[i], groundY);
  }

  drawWolf(wolfX, groundY);
  drawPigHero(worldX, groundY);
  pop();

  // 3. 煙火與閃電特效
  updateAndDrawEffects();

  // 4. 狀態切換與介面
  if (gameState === 'TITLE') {
    drawTitleOverlay();
  } else if (gameState === 'PLAY') {
    handleMovementAndLogic();
    drawHUD();
  } else if (gameState === 'QUIZ') {
    drawHUD();
    drawQuizPopup();
  } else if (gameState === 'END') {
    drawEndScreen();
  }
}

// 繪製隨進度變化的天空背景
function drawSkyAndEnvironment(progress, groundY) {
  let cMorning = color(135, 206, 250);
  let cSunset = color(255, 140, 90);
  let cNight = color(20, 24, 60);

  let skyColor;
  if (progress < 0.5) {
    skyColor = lerpColor(cMorning, cSunset, progress * 2);
  } else {
    skyColor = lerpColor(cSunset, cNight, (progress - 0.5) * 2);
  }
  background(skyColor);

  let sunX = lerp(width * 0.15, width * 0.85, progress);
  if (progress < 0.65) {
    noStroke();
    fill(255, 230, 100);
    circle(sunX, height * 0.18 + progress * 180, 70);
  } else {
    noStroke();
    fill(255, 250, 200);
    circle(width * 0.8, height * 0.18, 60);
    fill(skyColor);
    circle(width * 0.8 + 18, height * 0.18 - 8, 52);

    fill(255, 255, 220, map(progress, 0.65, 1, 0, 230));
    for (let i = 0; i < 18; i++) {
      let sx = (i * 137) % width;
      let sy = (i * 73) % (groundY * 0.6);
      circle(sx, sy, (i % 3) + 2);
    }
  }
}

// 繪製地板、樹木與出口小屋
function drawWorldObjects(groundY) {
  noStroke();
  fill(90, 170, 80);
  rect(-400, groundY, WORLD_WIDTH + 1000, height - groundY);
  fill(190, 155, 105);
  rect(-400, groundY, WORLD_WIDTH + 1000, 18);

  for (let tx = 200; tx < WORLD_WIDTH - 200; tx += 320) {
    fill(110, 70, 40);
    rect(tx - 10, groundY - 70, 20, 70);
    fill(60, 130, 60);
    circle(tx, groundY - 90, 75);
    circle(tx - 25, groundY - 70, 50);
    circle(tx + 25, groundY - 70, 50);
  }

  let hx = WORLD_WIDTH - 120;
  fill(245, 222, 179);
  stroke(120, 80, 40);
  strokeWeight(3);
  rect(hx, groundY - 120, 150, 120);
  fill(200, 70, 60);
  triangle(hx - 20, groundY - 120, hx + 170, groundY - 120, hx + 75, groundY - 200);
  fill(139, 69, 19);
  rect(hx + 52, groundY - 68, 46, 68, 6, 6, 0, 0);
  fill(255, 240, 120);
  rect(hx + 18, groundY - 95, 32, 32, 4);
  rect(hx + 100, groundY - 95, 32, 32, 4);

  noStroke();
  fill(255);
  textAlign(CENTER);
  textSize(20);
  text('溫暖的家', hx + 75, groundY - 215);
}

// 繪製小豬勇者
function drawPigHero(x, groundY) {
  let bob = sin(pigBounce) * 4;
  push();
  translate(x, groundY - 30 + bob);
  scale(pigFacing, 1);

  fill(220, 50, 50);
  noStroke();
  triangle(-10, -10, -35, 18, -5, 18);

  fill(255, 182, 193);
  stroke(180, 100, 110);
  strokeWeight(2);
  ellipse(0, 0, 54, 46);

  fill(255, 150, 170);
  ellipse(22, 4, 18, 14);
  fill(120, 50, 60);
  noStroke();
  circle(20, 3, 3);
  circle(26, 3, 3);

  fill(40);
  circle(12, -8, 6);

  fill(240, 140, 160);
  rect(-14, 18, 10, 12, 3);
  rect(6, 18, 10, 12, 3);

  fill(180, 180, 200);
  stroke(80);
  strokeWeight(1.5);
  rect(14, -22, 6, 26, 2);
  fill(130, 80, 40);
  rect(10, 0, 14, 5, 2);

  pop();
}

// 繪製小狗關主
function drawDogGuard(g, groundY) {
  let offsetY = g.movedAside ? -95 : 0;
  push();
  translate(g.x, groundY - 36 + offsetY);

  fill(g.color);
  stroke(70, 50, 30);
  strokeWeight(2);
  rect(-22, -20, 44, 56, 10);

  triangle(-20, -18, -28, -42, -8, -22);
  triangle(20, -18, 28, -42, 8, -22);

  fill(30);
  noStroke();
  circle(-8, -4, 6);
  circle(8, -4, 6);
  ellipse(0, 6, 10, 7);

  fill(255);
  textAlign(CENTER);
  textSize(14);
  text(g.name, 0, -48);

  if (!g.cleared) {
    fill(255, 215, 0);
    textSize(24);
    text('!', 0, -68 + sin(frameCount * 0.1) * 4);
  }
  pop();
}

// 繪製大野狼
function drawWolf(x, groundY) {
  push();
  translate(x, groundY - 38);

  fill(90);
  noStroke();
  ellipse(-34, 4, 28, 12);

  fill(100, 105, 115);
  stroke(40);
  strokeWeight(2);
  ellipse(0, 4, 68, 48);

  triangle(14, -14, 22, -40, 32, -12);
  triangle(24, -14, 34, -38, 40, -10);
  ellipse(28, -6, 36, 30);

  fill(255, 60, 60);
  noStroke();
  circle(34, -10, 6);

  fill(255, 200, 200);
  textAlign(CENTER);
  textSize(15);
  text('大野狼', 0, -46);

  pop();
}

// 處理移動、遇關主、大野狼追趕與回家判斷
function handleMovementAndLogic() {
  let moving = false;

  if (keyIsDown(RIGHT_ARROW) || keyIsDown(68)) {
    worldX += pigSpeed;
    pigFacing = 1;
    moving = true;
  } else if (keyIsDown(LEFT_ARROW) || keyIsDown(65)) {
    worldX -= pigSpeed;
    pigFacing = -1;
    moving = true;
  }

  worldX = constrain(worldX, 60, WORLD_WIDTH - 40);
  if (moving) {
    pigBounce += 0.25;
  }

  wolfX += wolfSpeed;
  if (wolfX > worldX - 95) {
    wolfX = worldX - 95;
  }

  for (let i = 0; i < guards.length; i++) {
    let g = guards[i];
    if (!g.cleared && abs(worldX - g.x) < 65) {
      gameState = 'QUIZ';
      activeGuardIndex = i;
      break;
    }
  }

  if (worldX >= WORLD_WIDTH - 130) {
    gameState = 'END';
  }
}

// 開始畫面
function drawTitleOverlay() {
  fill(0, 0, 0, 140);
  rect(0, 0, width, height);

  fill(255, 230, 150);
  textAlign(CENTER, CENTER);
  textSize(46);
  text('小豬勇者回家記', width / 2, height * 0.34);

  fill(255);
  textSize(20);
  text('使用 ← → 方向鍵（或 A / D）前進\n通過三位小狗關主的考驗，趕在夜晚回家躲避大野狼！', width / 2, height * 0.47);

  fill(210, 240, 255);
  textSize(15);
  text(questionSourceText, width / 2, height * 0.56);

  let bx = width / 2 - 110;
  let by = height * 0.63;
  fill(255, 130, 140);
  stroke(255);
  strokeWeight(3);
  rect(bx, by, 220, 60, 15);
  noStroke();
  fill(255);
  textSize(26);
  text('開始冒險', width / 2, by + 30);
}

// 狀態列
function drawHUD() {
  fill(0, 0, 0, 120);
  noStroke();
  rect(16, 16, 260, 44, 10);

  fill(255);
  textAlign(LEFT, CENTER);
  textSize(18);
  text(`答對題數：${score} / 3`, 32, 38);

  if (feedbackTimer > 0) {
    textAlign(CENTER, CENTER);
    textSize(36);
    fill(feedbackText.includes('答對') ? color(255, 240, 80) : color(255, 100, 100));
    text(feedbackText, width / 2, height * 0.22);
    feedbackTimer--;
  }
}

// 答題視窗
function drawQuizPopup() {
  if (!selectedQuestions[activeGuardIndex]) {
    gameState = 'PLAY';
    return;
  }

  let q = selectedQuestions[activeGuardIndex];
  let g = guards[activeGuardIndex];

  fill(0, 0, 0, 150);
  rect(0, 0, width, height);

  let pw = min(560, width * 0.9);
  let ph = 340;
  let px = (width - pw) / 2;
  let py = (height - ph) / 2;

  fill(255, 250, 240);
  stroke(g.color);
  strokeWeight(5);
  rect(px, py, pw, ph, 18);

  noStroke();
  fill(80, 50, 30);
  textAlign(CENTER, TOP);
  textSize(20);
  text(`${g.name} 擋住了去路！請回答：`, width / 2, py + 24);

  fill(30);
  textSize(24);
  text(q.question, px + 30, py + 70, pw - 60, 80);

  optionButtons = [];
  let opts = [
    { key: 'A', label: `A. ${q.optA}` },
    { key: 'B', label: `B. ${q.optB}` },
    { key: 'C', label: `C. ${q.optC}` }
  ];

  for (let i = 0; i < opts.length; i++) {
    let bx = px + 40;
    let by = py + 150 + i * 58;
    let bw = pw - 80;
    let bh = 46;

    optionButtons.push({ x: bx, y: by, w: bw, h: bh, key: opts[i].key });

    let hovered = mouseX > bx && mouseX < bx + bw && mouseY > by && mouseY < by + bh;
    fill(hovered ? color(255, 210, 130) : color(235, 225, 210));
    stroke(150, 120, 90);
    strokeWeight(2);
    rect(bx, by, bw, bh, 10);

    noStroke();
    fill(40);
    textAlign(LEFT, CENTER);
    textSize(20);
    text(opts[i].label, bx + 20, by + bh / 2);
  }
}

// 滑鼠點擊偵測
function mousePressed() {
  if (gameState === 'TITLE') {
    let bx = width / 2 - 110;
    let by = height * 0.63;
    if (mouseX > bx && mouseX < bx + 220 && mouseY > by && mouseY < by + 60) {
      gameState = 'PLAY';
    }
  } else if (gameState === 'QUIZ') {
    for (let btn of optionButtons) {
      if (mouseX > btn.x && mouseX < btn.x + btn.w && mouseY > btn.y && mouseY < btn.y + btn.h) {
        submitAnswer(btn.key);
        break;
      }
    }
  } else if (gameState === 'END') {
    let bx = width / 2 - 110;
    let by = height * 0.68;
    if (mouseX > bx && mouseX < bx + 220 && mouseY > by && mouseY < by + 56) {
      initGame();
      gameState = 'PLAY';
    }
  }
}

// 提交答案
function submitAnswer(chosenKey) {
  let q = selectedQuestions[activeGuardIndex];
  let g = guards[activeGuardIndex];

  if (chosenKey === q.answer) {
    score++;
    feedbackText = '答對了！煙火慶祝！';
    spawnFireworks(width * 0.5, height * 0.35);
    spawnFireworks(width * 0.3, height * 0.3);
    spawnFireworks(width * 0.7, height * 0.3);
  } else {
    feedbackText = '答錯了！不過還是可以前進喔！';
    lightningTimer = 18;
  }

  feedbackTimer = 100;
  g.cleared = true;
  g.movedAside = true;
  activeGuardIndex = -1;
  gameState = 'PLAY';
}

// 產生煙火
function spawnFireworks(cx, cy) {
  let colors = ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4', '#FF99C8'];
  for (let i = 0; i < 40; i++) {
    let angle = random(TWO_PI);
    let speed = random(2, 7);
    fireworks.push({
      x: cx,
      y: cy,
      vx: cos(angle) * speed,
      vy: sin(angle) * speed,
      life: 255,
      col: random(colors)
    });
  }
}

// 更新並繪製特效
function updateAndDrawEffects() {
  for (let i = fireworks.length - 1; i >= 0; i--) {
    let p = fireworks[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.08;
    p.life -= 4;

    noStroke();
    let c = color(p.col);
    c.setAlpha(p.life);
    fill(c);
    circle(p.x, p.y, 8);

    if (p.life <= 0) {
      fireworks.splice(i, 1);
    }
  }

  if (lightningTimer > 0) {
    fill(255, 255, 200, map(lightningTimer, 0, 18, 0, 140));
    rect(0, 0, width, height);

    stroke(255, 255, 100);
    strokeWeight(8);
    noFill();
    let lx = width * 0.5 + random(-80, 80);
    beginShape();
    vertex(lx, 0);
    vertex(lx - 40, height * 0.25);
    vertex(lx + 30, height * 0.45);
    vertex(lx - 20, height * 0.72);
    endShape();

    lightningTimer--;
  }
}

// 結算畫面
function drawEndScreen() {
  fill(0, 0, 0, 175);
  rect(0, 0, width, height);

  let msg = '';
  if (score === 3) {
    msg = '太棒了！三題全對，你是超級聰明的小豬勇者！';
  } else if (score === 2) {
    msg = '做得很好！成功甩開大野狼，安全回到溫暖的家！';
  } else {
    msg = '辛苦了！雖然路上遇到一點挑戰，但你還是勇敢到家了！';
  }

  fill(255, 230, 120);
  textAlign(CENTER, CENTER);
  textSize(42);
  text('安全回到家了！', width / 2, height * 0.3);

  fill(255);
  textSize(28);
  text(`本局成績：答對 ${score} / 3 題`, width / 2, height * 0.43);

  textSize(22);
  fill(200, 255, 200);
  text(msg, width / 2, height * 0.53);

  let bx = width / 2 - 110;
  let by = height * 0.68;
  fill(100, 190, 120);
  stroke(255);
  strokeWeight(3);
  rect(bx, by, 220, 56, 14);
  noStroke();
  fill(255);
  textSize(24);
  text('再玩一次', width / 2, by + 28);
}