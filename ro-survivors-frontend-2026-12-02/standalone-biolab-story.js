// The combat world stays loaded while the party meets the princess in Prontera.
export function createBiolabStory(Base, { text, cell, shot, actor, palace, gasp, music, burst }) {
  return class BiolabStory extends Base {
    phase = "palace";
    party = {};
    actors = [];
    defeated = 0;
    disposed = false;
    guardDoor = cell(149, 168);

    constructor(game, assets) {
      super(game);
      this.assets = assets;
      this.speakers = {
        princess: { name: text("Princess", "公主"), color: "#c0508a", sprite: "npc_princess" },
        haru: { name: "Haru", color: "#346ab0", actor: () => this.party.haru },
        lain: { name: "Lain", color: "#b14276", actor: () => this.party.lain },
        selene: { name: "Selene", color: "#7946a4", actor: () => this.party.selene },
        guard: { name: text("Palace guard", "王宮守衛"), color: "#385583", sprite: "npc_guard" },
        director: { name: text("Director", "研究所所長"), color: "#844736", sprite: "npc_lab_director" },
      };
      this.begin();
      this.opening().catch(error => this.sceneError(error));
    }

    destroy() {
      this.disposed = true;
      super.destroy();
    }

    sceneError(error) {
      if (this.disposed) return;
      console.error("Biolab scene failed", error);
      this.fadeEl.classList.remove("on");
      this.hush();
      if (this.phase === "ending") this.finish();
      else if (this.phase === "guard") this.startSecondWave();
      else this.startSearch();
    }

    placePlayer({ x, y }, facing) {
      const player = this.g.player;
      [player.x, player.y] = this.walkable(x, y);
      player.facingX = facing.x - player.x;
      player.facingY = facing.y - player.y;
      this.g.releaseKeys();
      this.g.movePath = null;
    }

    group(at, positions) {
      for (const [name, point] of Object.entries(positions)) {
        const [x, y] = this.walkable(point.x, point.y);
        let member = this.party[name];
        if (!member) {
          member = actor(this.assets[name], x, y, name === "selene" ? "mage" : "gunslinger");
          this.g.entityLayer.addChild(member.p.view);
          this.party[name] = member;
          this.actors.push(member);
        }
        member.p.x = x;
        member.p.y = y;
        member.p.view.visible = true;
        member.face(at.x, at.y);
      }
    }

    hideParty() {
      for (const member of Object.values(this.party)) member.p.view.visible = false;
    }

    async opening() {
      await this.blackout(1, 0);
      await palace(this, async () => {
        const princess = cell(72, 46), hall = cell(75, 46);
        this.placePlayer(hall, princess);
        this.group(princess, { haru: cell(75, 48), lain: cell(76.5, 46.8), selene: cell(74.5, 44) });
        const guest = this.npc("npc_princess", princess.x, princess.y, hall.x, hall.y);
        this.actors.push(guest);
        const wide = shot(88, 57, 8, 74, 46, 45);
        const group = shot(82, 53, 5, 74, 46, 44);
        this.cut(wide);
        await this.blackout(0, .5);
        await this.pan(wide, group, .85);
        await this.say("princess", text(
          "Remember the missing royal seal? I've found out who stole it.",
          "還記得那枚失竊的王室副印嗎？我已經查出是誰偷走它了。"));
        await this.say("haru", text("Who?", "是誰？"));
        await this.say("princess", text(
          "…My teacher. The former royal alchemist.",
          "……我的老師。前任宮廷鍊金術師。"));
        this.emote(this.party.selene, gasp);
        await this.say("selene", text(
          "Him… Has it really been ten years since His Majesty banished him?",
          "居然是他……自從陛下將他逐出王國，已經過了十年了吧。"));
        this.party.lain.face(this.party.selene.x, this.party.selene.y);
        await this.say("lain", text("You knew him too?", "妳也認識他？"));
        await this.say("selene", text(
          "I did. I heard Rekenber hired him after he left the palace. He runs their laboratory now.",
          "嗯。聽說他離開王宮後，便受聘於雷根貝勒公司，如今已經坐上研究所所長的位置了。"));
        guest.face(this.party.selene.x, this.party.selene.y);
        await this.say("princess", text("Selene, where can we find him?", "Selene，妳知道去哪裡能找到他嗎？"));
        await this.say("selene", text(
          "Lighthalzen. Rekenber has a biological laboratory there. If he's still pursuing his old research… that's where I'd look.",
          "里希塔樂鎮。雷根貝勒公司在那裡有一座活體實驗研究所。如果他還在繼續當年的研究……多半就在那裡。"));
        guest.face(hall.x, hall.y);
        await this.say("princess", text(
          "Adventurer, I have one more favor to ask. Find him for me.",
          "冒險者，我想再拜託你一次。替我找到他。"));
        this.hush();
        await this.pan(group, shot(78, 50, 3.2, 72.5, 46, 36), .65);
        await this.say("princess", text("I need to know… why he did it.", "我想知道……他為什麼要這麼做。"));
        this.hush();
        await this.blackout(1, .45);
        guest.view.visible = false;
      });
      if (this.disposed) return;
      this.phase = "tanks";
      const tube = cell(186.5, 247);
      this.placePlayer(cell(192, 247), tube);
      this.group(tube, { haru: cell(191, 249), lain: cell(191, 245), selene: cell(193, 244) });
      const wide = shot(195, 260, 8, 190, 247, 48);
      const close = shot(186.5, 253, 3.6, 186.5, 247, 48);
      this.cut(wide);
      await this.blackout(0, .55);
      await this.say("haru", text("Hey… Is this place always empty?", "喂……這地方平常都沒人的嗎？"));
      await this.say("lain", text("Wait. There's something in there…", "等等，裡面好像有什麼東西……"));
      this.hush();
      // Cut across the raised walkway. An orbit through it puts the camera inside the floor.
      this.cut(close);
      this.hideParty();
      this.g.player.view.visible = false;
      // The tank is solid scenery. Align the sprite with its front glass and
      // lift its feet above the lower metal rim while it is suspended.
      const lift = 86, scale = .45;
      const figure = this.npc("whikebain", tube.x, tube.y + 48, tube.x, tube.y + 100, scale);
      this.actors.push(figure);
      const shadow = figure.view.children.find(child => child.decal?.kind === "shadow");
      if (shadow) shadow.visible = false;
      figure.view.groundLift = lift;
      figure.sprite.tint = 0xceffff;
      await this.wait(.3);
      await this.say("haru", text("Is that… a person?", "那是……人？"));
      await this.say("selene", "……");
      this.hush();
      burst(this.g, figure.x, figure.y);
      figure.sprite.tint = 0xffffff;
      const start = this.clock, duration = .55;
      const landing = tube.y + 92;
      this.loop("capsule", 0, () => {
        const progress = Math.min(1, (this.clock - start) / duration);
        figure.view.groundLift = lift * (1 - progress * progress);
        figure.sprite.scale.set(scale + (1 - scale) * progress);
      });
      await Promise.all([
        this.pan(close, shot(186.5, 252.8, 6, 186.5, 249.6, 41), duration),
        this.walk(figure, tube.x, landing, (landing - figure.y) / duration),
      ]);
      this.loops.delete("capsule");
      if (shadow) shadow.visible = true;
      await this.say("selene", text("Get back! Watch out!", "退後！小心牠們！"));
      this.hush();
      this.g.player.view.visible = true;
      this.cut(wide);
      await this.backToPlayer(.5);
      this.startSearch();
    }

    startSearch() {
      const game = this.g;
      for (const member of this.actors) (member.p?.view ?? member.view).visible = false;
      game.player.view.visible = true;
      this.placePlayer(cell(...game.script.start), this.guardDoor);
      this.phase = "search";
      this.nextAt = game.time + 12;
      this.quest(text("Find the director", "尋找研究所所長"), this.guardDoor);
      this.end();
    }

    // Never advance a wave until the corresponding experiment has actually fallen.
    onKill(enemy) {
      const game = this.g;
      if (game.script.bosses[this.defeated]?.id !== enemy.def.id) return;
      this.defeated++;
      this.nextAt = game.time + 5;
      if (this.defeated === game.script.bosses.length - 1) {
        this.quest(text("Investigate the voice behind the bars", "循著呼救聲找到王宮守衛"), this.guardDoor);
      } else {
        this.updateObjective();
      }
    }

    updateObjective() {
      const count = this.defeated + "/" + this.g.script.bosses.length;
      this.questText(text("Defeat the MVPs", "擊敗闇職業 MVP") + "  " + count);
    }

    step(dt, cutscene) {
      for (const member of this.actors) member.update(dt);
      const game = this.g;
      if (cutscene || game.state !== "playing" || game.player.dead) return;
      if (this.defeated === game.script.bosses.length) {
        this.phase = "ending";
        this.begin();
        this.ending().catch(error => this.sceneError(error));
        return;
      }
      if (this.phase === "search" && this.defeated === game.script.bosses.length - 1) {
        const { x, y } = this.guardDoor;
        if (Math.hypot(game.player.x - x, game.player.y - y) <= 100 &&
            game.walk.lineClear(game.player.x, game.player.y, x, y)) {
          this.phase = "guard";
          this.begin();
          this.meetGuard().catch(error => this.sceneError(error));
        }
        return;
      }
      if (game.nextBoss !== this.defeated || game.time < this.nextAt) return;
      const next = game.script.bosses[game.nextBoss];
      const spawn = game.spawnPoint();
      if (!spawn || !game.spawnBoss(next.id, spawn.x, spawn.y)) return;
      game.nextBoss++;
      this.updateObjective();
      music("boss");
      if (game.nextBoss === game.script.bosses.length) game.clearMobs();
    }

    async meetGuard() {
      const game = this.g;
      game.fadeMobs();
      this.target = null;
      const guard = cell(149, 162);
      this.placePlayer(this.guardDoor, guard);
      this.group(guard, { haru: cell(152, 167), lain: cell(147, 167), selene: cell(148, 165) });
      this.guard = this.npc("npc_guard", guard.x, guard.y, game.player.x, game.player.y);
      this.actors.push(this.guard);
      const wide = shot(151, 177, 11, 150, 165, 46);
      this.cut(wide);
      await this.pan(wide, shot(150, 175, 9, 149, 165, 44), .7);
      await this.say("guard", text("You… You're from Prontera! Please, get me out!", "你們……是普隆德拉來的？快放我出去！"));
      await this.say("lain", text(
        "I saw you at the wedding. You opened the gate for the carriage.",
        "我見過你。婚禮那晚，是你替那輛馬車開的門。"));
      await this.say("guard", text(
        "The wedding? They locked me up three days before it.",
        "婚禮？早在那之前三天，我就被關進來了。"));
      await this.say("guard", text(
        "They took six of us. Last night I saw the night watch go by… all six of us, in our uniforms.",
        "我們一班六個人，全在這裡。昨晚有人來換哨……六個，穿著我們的制服。"));
      await this.say("guard", text("The one carrying the keys had my face.", "拿著鑰匙的那個，長得跟我一模一樣。"));
      await this.say("selene", text(
        "Haru, Lain, get them out. Adventurer, the director's office is just beyond that passage.",
        "Haru、Lain，帶他們出去。冒險者，穿過前面的通道就是所長室了。"));
      this.hush();
      await this.blackout(1, .4);
      this.hideParty();
      this.guard.view.visible = false;
      const passage = cell(150, 149);
      this.placePlayer(passage, cell(150, 140));
      this.cut(shot(155, 161, 8, 150, 149, 48));
      await this.blackout(0, .45);
      await this.backToPlayer(.45);
      this.startSecondWave();
    }

    startSecondWave() {
      this.hideParty();
      if (this.guard) this.guard.view.visible = false;
      this.phase = "passage";
      this.target = null;
      this.nextAt = this.g.time + 2;
      this.quest(text("Clear the passage to the director's office", "突破所長室前的通道"));
      this.end();
    }

    async ending() {
      const game = this.g;
      game.fadeMobs();
      this.questText("");
      game.releaseKeys();
      game.movePath = null;
      await this.blackout(1, .45);
      const director = cell(148, 169), player = cell(150, 174);
      this.placePlayer(player, director);
      this.group(director, { selene: cell(147, 173) });
      const chief = this.npc("npc_lab_director", director.x, director.y, player.x, player.y);
      this.actors.push(chief);
      const wide = shot(155, 184, 8, 149, 172, 42);
      this.cut(wide);
      await this.blackout(0, .5);
      await this.say("director", text("Ten years, Selene. You still knock the same way.", "十年了，Selene。妳敲門的方式還是一點都沒變。"));
      await this.say("selene", text("The princess sent us. She wants to know why.", "公主託我們來找你。她想知道，為什麼是你？"));
      this.hush();
      await this.pan(wide, shot(153, 176, 4, 148, 169, 38), .7);
      await this.say("director", text(
        "She used to ask me that every day. Even after the palace bells rang for supper.",
        "她小時候也總有問不完的為什麼。晚膳的鐘響了，還捨不得下課。"));
      await this.say("selene", text("You used the royal seal to let the orcs through. You owe her an answer.", "是你用王室副印放走了獸人。這次，你欠她一個答案。"));
      chief.face(player.x, player.y);
      await this.say("director", text(
        "Tell her I received her message. And thank her for sending me such a remarkable specimen.",
        "替我轉告她，口信我收到了。還得謝謝她，送來這麼難得的樣本。"));
      this.hush();
      this.cut(shot(155, 179, 3.4, 150, 174, 38));
      await this.wait(.7);
      await this.blackout(1, .65);
      this.finish();
    }

    finish() {
      if (this.disposed) return;
      this.phase = "done";
      this.end();
      this.fadeEl.classList.remove("on");
      this.g.storyWin();
    }
  };
}
