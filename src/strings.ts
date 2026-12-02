// The Middle Scoop: this toy's own interface text in five languages (toy-specific, not a shared file).
// Gags: spec section 5; the landing tags for ?m=1 and ?m=0: section 9.

const en = {
  name_scoop: "The Middle Scoop",
  desc_scoop: "Half a watermelon and a steel spoon. Push the spoon in, drag a little, lift: one round scoop of red, wet, sugary flesh, eaten in two bites. The spoon pushes back in the flesh and glides over the holes, juice gathers in the pits and the seeds come out. The middle is the sweetest: eat it first, or leave it for someone and send them the melon.",
  hint_scoop: "Push the spoon in · drag a little · lift",
  share_scoop: "Half a watermelon and a spoon. The middle is yours:",
  scoop_count: "Scoop {n}",
  scoop_mid_first: "You ate the middle first. For yourself.",
  scoop_mid_saved: "You saved the middle. Who is it for?",
  scoop_knock1: "Is it ripe?",
  scoop_knock2: "Nobody can tell. You knock anyway.",
  scoop_seeds: "They told us a melon would grow in your stomach.",
  scoop_half: "You said half.",
  scoop_rind: "That is rind now.",
  scoop_bowl: "Half a melon, one person, one spoon.",
  scoop_next: "Tap for another half",
  scoop_tag1: "Someone left you the middle scoop.",
  scoop_tag0: "Someone ate the middle. The rest is all yours.",
}

const zhCN: typeof en = {
  name_scoop: "中间那一勺",
  desc_scoop: "半个西瓜，一把不锈钢勺。勺子按进去，拖一小段，提起来：一勺红红的、带汁、起沙的瓜瓤，两口吃掉。勺子在瓜瓤里有阻力，划过挖空的地方很顺，坑里会积瓜汁，西瓜籽会露出来。中间那一勺最甜：自己先吃，或者留给一个人，把这半个瓜发给他。",
  hint_scoop: "勺子按进去 · 拖一下 · 提起来",
  share_scoop: "这儿有半个西瓜和一把勺。中间那勺归你：",
  scoop_count: "吃瓜 · 第 {n} 勺",
  scoop_mid_first: "中间那勺，你自己先吃了。",
  scoop_mid_saved: "中间那勺还留着。留给谁的？",
  scoop_knock1: "这瓜保熟吗？",
  scoop_knock2: "听不出来。但要敲。",
  scoop_seeds: "小时候听说，吞下去肚子里会长西瓜。",
  scoop_half: "说好只吃一半的。",
  scoop_rind: "再挖就是皮了。",
  scoop_bowl: "半个西瓜，一个人，一把勺。",
  scoop_next: "点一下，再来半个",
  scoop_tag1: "有人把中间那一勺留给了你。",
  scoop_tag0: "有人把中间那勺吃了。剩下的都是你的。",
}

const es: typeof en = {
  name_scoop: "La Cucharada del Centro",
  desc_scoop: "Media sandía y una cuchara de acero. Hunde la cuchara, arrastra un poco y levanta: una bola de pulpa roja, jugosa y arenosa, en dos bocados. La cuchara se resiste en la pulpa y se desliza sobre los huecos, el zumo se junta en los hoyos y salen las pepitas. El centro es lo más dulce: cómetelo primero o guárdaselo a alguien y mándale la sandía.",
  hint_scoop: "Hunde la cuchara · arrastra un poco · levanta",
  share_scoop: "Media sandía y una cuchara. El centro es tuyo:",
  scoop_count: "Cucharada {n}",
  scoop_mid_first: "Te comiste el centro primero. Para ti.",
  scoop_mid_saved: "Has guardado el centro. ¿Para quién es?",
  scoop_knock1: "¿Estará madura?",
  scoop_knock2: "Nadie lo sabe. Pero se golpea igual.",
  scoop_seeds: "Decían que si te tragabas una, te crecería una sandía dentro.",
  scoop_half: "Dijiste que solo la mitad.",
  scoop_rind: "Eso ya es corteza.",
  scoop_bowl: "Media sandía, una persona, una cuchara.",
  scoop_next: "Toca para otra mitad",
  scoop_tag1: "Alguien te ha guardado la cucharada del centro.",
  scoop_tag0: "Alguien se comió el centro. Todo lo demás es tuyo.",
}

const fr: typeof en = {
  name_scoop: "La Cuillère du Milieu",
  desc_scoop: "Une demi-pastèque et une cuillère en inox. Enfoncez la cuillère, tirez un peu, soulevez : une boule de chair rouge, juteuse et sablée, mangée en deux bouchées. La cuillère résiste dans la chair et glisse sur les trous, le jus s’amasse dans les creux et les pépins apparaissent. Le milieu est le plus sucré : mangez-le d’abord, ou gardez-le pour quelqu’un et envoyez-lui la pastèque.",
  hint_scoop: "Enfoncez la cuillère · tirez un peu · soulevez",
  share_scoop: "Une demi-pastèque et une cuillère. Le milieu est pour toi :",
  scoop_count: "Cuillerée {n}",
  scoop_mid_first: "Vous avez mangé le milieu en premier. Pour vous.",
  scoop_mid_saved: "Vous avez gardé le milieu. C’est pour qui ?",
  scoop_knock1: "Elle est mûre ?",
  scoop_knock2: "Personne ne sait. On frappe quand même.",
  scoop_seeds: "On disait qu’une pastèque vous pousserait dans le ventre.",
  scoop_half: "Vous aviez dit la moitié.",
  scoop_rind: "Là, c’est l’écorce.",
  scoop_bowl: "Une demi-pastèque, une personne, une cuillère.",
  scoop_next: "Touchez pour une autre moitié",
  scoop_tag1: "Quelqu’un vous a gardé la cuillère du milieu.",
  scoop_tag0: "Quelqu’un a mangé le milieu. Tout le reste est à vous.",
}

const ja: typeof en = {
  name_scoop: "まん中のひとさじ",
  desc_scoop: "半分のスイカとステンレスのスプーン。スプーンを押し込んで、少し引いて、持ち上げる。赤くてみずみずしい、シャリっとした果肉がひとさじ、ふた口で消えます。果肉の中ではスプーンが重く、くぼみの上はすっと滑ります。穴には果汁がたまり、種が顔を出します。まん中がいちばん甘い。先に食べるか、誰かのために残して送るか。",
  hint_scoop: "スプーンを押し込む · 少し引く · 持ち上げる",
  share_scoop: "スイカ半分とスプーン。まん中はあなたの分：",
  scoop_count: "スイカ · {n} さじ目",
  scoop_mid_first: "まん中を先に食べましたね。自分で。",
  scoop_mid_saved: "まん中が残っています。誰の分？",
  scoop_knock1: "このスイカ、熟れてる？",
  scoop_knock2: "聞いても分からない。でも叩く。",
  scoop_seeds: "種を飲むとお腹からスイカが生える、と言われました。",
  scoop_half: "半分だけって言ったのに。",
  scoop_rind: "そこはもう皮です。",
  scoop_bowl: "スイカ半分、ひとり、スプーン一本。",
  scoop_next: "タップしてもう半分",
  scoop_tag1: "誰かがまん中のひとさじを残してくれました。",
  scoop_tag0: "誰かがまん中を食べました。残りは全部あなたの分。",
}

export default { en, 'zh-CN': zhCN, es, fr, ja }
