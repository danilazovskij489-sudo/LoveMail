// Каждая сцена рисуется в координатах 320 × 352. В письме хранится только её постоянный ключ.
const Postcards = (() => {
  const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
  const path = (d, fill, attr = "") => `<path fill="${fill}" d="${d}" ${attr}/>`;
  const line = (d, c, w = 3) => path(d, "none", `stroke="${c}" stroke-width="${w}"`);
  const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const oval = (x, y, w, h, c) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}"/>`;
  const box = (x, y, w, h, r, c) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const at = (x, y, s, a, svg) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">${svg}</g>`;
  const move = (name, svg, delay = 0) => `<g class="${name}" style="animation-delay:-${delay}s">${svg}</g>`;
  const mirror = (svg) => `<g transform="scale(-1 1)">${svg}</g>`;
  const pair = (svg) => svg + mirror(svg);
  const rim = (svg, color = "#562f41", w = 2.7) => `<g stroke="${color}" stroke-width="${w}">${svg}</g>`;
  const ink = "#482b3a",
    cream = "#fff7e2",
    light = "#fffdfa",
    gold = "#ffce64",
    red = "#ef435c";
  const heart = (x, y, s, c = red, a = 0) =>
    at(
      x,
      y,
      s,
      a,
      path("M0 17C-6 12-24 0-17-11Q-9-21 0-10Q10-21 17-11C24 0 6 13 0 17", c) +
        line("M-12-5Q-11-9-7-9", "#ffffff77", 3),
    );
  const star = (x, y, r, c = cream) =>
    at(x, y, r / 10, 0, path("M0-12Q1-1 9 0Q1 1 0 12Q-1 1-9 0Q-1-1 0-12", c));
  const shine = (x, y, r, c) => move("spark", star(x, y, r, c), Math.abs(x * 0.04));
  const topper = path("M0-17L5-6 17-5 8 4 11 16 0 10-11 16-8 4-17-5-5-6Z", "url(#gold)");
  const halo = (x, y, r) => dot(x, y, r, "url(#halo)");
  const shadow = (y, w = 104, c = "#48214122") => oval(160, y, w, 12, c);
  const cloud = (x, y, s, c = "#fff9ee") =>
    at(x, y, s, 0, path("M-63 2Q-66-14-42-13C-42-39-5-52 10-22Q36-31 42-9Q65-9 64 3Z", c));
  function eyes(c, smile) {
    const e = smile
      ? line("M15 0q5-10 11 0", c, 3.8)
      : move("blink", oval(20, 0, 4.6, 6, c) + dot(21, -2, 1.35, light));
    return (
      pair(e + oval(32, 9, 8, 4.8, "#ff918caa") + line("M29 8l-1 2M34 8l-1 2", "#ffdad6", 1.3)) +
      line("M-8 6q3 7 8 1q5 6 8-1", c, 2.4) +
      oval(0, 4, 3.6, 2.4, "#cd6769")
    );
  }
  function pet(kind, fur, open = false) {
    const dark = fur === "#39364b",
      outline = dark ? "#211d37" : "#603943",
      face = dark ? cream : ink;
    const ears =
      kind === "cat"
        ? pair(
            rim(path("M18-32Q41-55 44-48Q51-34 47-4Z", fur), outline) +
              path("M27-30L41-41 42-19Z", "#f6a398"),
          )
        : kind === "bear"
          ? pair(rim(dot(35, -28, 17, fur), outline) + dot(35, -28, 10, "#ed997c"))
          : pair(rim(oval(20, -47, 14, 39, fur), outline) + oval(20, -53, 7, 26, "#ffb8bb"));
    return (
      ears +
      rim(path("M-50 4C-50-21-34-37 0-37S50-21 50 4Q54 37 0 36Q-54 37-50 4", fur), outline) +
      (kind === "cat"
        ? pair(path("M30-26L42-23 45-10 35-20Z", fur) + line("M40 6l15-3M40 12l14 3", outline, 2.2)) +
          (fur === "#f5b477" ? path("M-16-34q3 23 9 0M-4-36q4 30 9 0M9-34q7 22 9 1", "#cf754b") : "")
        : "") +
      (kind === "bear" ? oval(0, 9, 17, 13, cream) : "") +
      eyes(face, !open)
    );
  }
  const paw = (x, y, c) =>
    rim(oval(x, y, 11, 9, c), "#603943", 2.3) + line(`M${x - 3} ${y + 4}v3m5-3v3`, "#60394388", 1.4);
  function kittens() {
    const body = (c) => rim(oval(0, 0, 42, 40, c)) + oval(0, 9, 31, 29, cream);
    return (
      shadow(247) +
      at(116, 204, 1, 0, body("#f5b477")) +
      at(204, 204, 1, 0, body(light)) +
      at(112, 151, 1.1, 10, move("sway", pet("cat", "#f5b477"))) +
      at(207, 151, 1.1, -9, move("sway", pet("cat", light, true), 1.6)) +
      move("pulse", heart(160, 213, 1.65, "url(#ruby)")) +
      paw(124, 209, "#f5b477") +
      paw(196, 209, light) +
      paw(90, 237, "#f5b477") +
      paw(230, 237, light) +
      move(
        "float",
        heart(160, 71, 1.1, "url(#ruby)", -8) +
          heart(112, 65, 0.4, "#ff7496", -21) +
          heart(203, 51, 0.55, "#ed5a74", 17),
      ) +
      shine(54, 91, 12) +
      shine(267, 114, 10) +
      shine(61, 205, 8) +
      shine(249, 231, 10)
    );
  }
  function fir(x, y, s, c = "#286966", snow = false) {
    const tier =
      path("M0-79Q-9-43-42-9Q-25 2 0 1Q25 2 42-9Q9-43 0-79", c) +
      (snow
        ? path(
            "M0-79Q-9-43-41-10Q-36-2-26-11Q-18-5-11-19Q-2-11 4-24Q13-12 21-16Q28-6 40-11Q8-50 0-79",
            "#effcff",
          )
        : "");
    return at(
      x,
      y,
      s,
      0,
      box(-5, -33, 10, 39, 3, "#894c46") + tier + at(0, -29, 0.83, 0, tier) + at(0, -52, 0.66, 0, tier),
    );
  }
  function hill(night = false) {
    return (
      path("M0 220Q100 154 320 214V352H0Z", night ? "#627cae" : "#c4e1f3") +
      many(8, (i) =>
        fir(
          [0, 31, 61, 83, 239, 256, 288, 315][i],
          213 + ((i * 19) % 26),
          [1.6, 1, 0.65, 0.42, 0.71, 0.95, 1.35, 1.8][i],
          night ? "#324471" : "#6fa7be",
          true,
        ),
      ) +
      path("M0 226Q85 207 189 231T320 218V352H0Z", night ? "#afcaeb" : "#e6f4ff") +
      path("M0 240Q155 267 320 222V352H0Z", "url(#snow)")
    );
  }
  function gift(x, y, s, c, tape) {
    return at(
      x,
      y,
      s,
      0,
      box(-22, -36, 44, 36, 3, c) +
        box(-22, -33, 44, 8, 0, "#540c2b35") +
        box(-25, -40, 50, 10, 2, c) +
        box(-5, -40, 10, 40, 0, tape) +
        pair(line("M0-40C-34-45-11-70 0-40", tape, 4)),
    );
  }
  function tree(x, y, s) {
    return at(
      x,
      y,
      s,
      0,
      box(-10, -40, 20, 40, 4, "#8a4241") +
        many(4, (i) =>
          at(
            0,
            -22 - i * 37,
            1 - i * 0.17,
            0,
            path(
              "M0-100Q-26-54-80-9Q-64 4-46 0Q-31 13-15 6Q0 21 15 6Q31 13 46 0Q64 4 80-9Q26-54 0-100",
              "url(#pine)",
            ) +
              line("M-60-30Q0 8 60-30", "#ffce68", 2) +
              many(7, (j) => {
                let xx = j * 19 - 57,
                  yy = -11 - xx * xx * 0.005;
                return move("glow", halo(xx, yy, 15) + dot(xx, yy, 3.8, cream), j * 0.33);
              }) +
              dot(i % 2 ? -21 : 21, -35, 9, red) +
              dot(i % 2 ? -24 : 18, -38, 3, cream),
          ),
        ) +
        move("pulse", halo(0, -184, 42) + at(0, -184, 1, 0, topper)),
    );
  }
  function pine() {
    return (
      hill(true) +
      shadow(250) +
      tree(160, 243, 1) +
      gift(101, 245, 0.94, "#ed4160", gold) +
      gift(207, 250, 1.22, "#ce2947", cream) +
      gift(170, 257, 0.73, gold, red) +
      shine(75, 90, 8) +
      shine(255, 132, 11)
    );
  }
  function leaf(x, y, s, a, c = "#529279") {
    return at(x, y, s, a, path("M0 0Q-24-19 0-43Q22-22 0 0", c) + line("M0 1V-29", "#fffece80", 1.6));
  }
  function bloom(x, y, s, c = light) {
    return at(
      x,
      y,
      s,
      0,
      many(8, (i) => at(0, 0, 1, i * 45, oval(0, -12, 6, 12, c))) +
        dot(0, 0, 8, "#ffae43") +
        dot(-2, -2, 3, "#ffda78"),
    );
  }
  function envelope() {
    const garden =
      leaf(81, 164, 1.4, -59) +
      leaf(85, 139, 1.4, -21, "#75a28a") +
      leaf(230, 146, 1.45, 12) +
      leaf(234, 177, 1.68, 41, "#80b18c") +
      bloom(57, 136, 0.75) +
      bloom(245, 102, 0.72) +
      bloom(268, 159, 0.6);
    return (
      shadow(251) +
      move("sway", garden) +
      at(
        160,
        175,
        1,
        -7,
        path("M-94-31L-8-100Q0-106 8-100L94-31V67H-94Z", "#b72750") +
          move(
            "lift",
            box(-78, -78, 156, 135, 6, cream) +
              line("M-53-34H53M-53-22H37M-53-10H28", "#e8b895", 3) +
              heart(43, -57, 0.5, red, 12),
          ) +
          path("M-94-31L0 19 94-31V62Q94 68 88 68H-88Q-94 68-94 62Z", "url(#ruby)") +
          path("M-91 67L-12 5Q0-3 12 5L91 67Z", "#fa5f70") +
          dot(0, 12, 23, "#b42946") +
          dot(0, 10, 22, "#dd2846") +
          rim(dot(0, 10, 18, "#cf2844"), "#ff7781", 1.6) +
          heart(0, 10, 0.63, cream),
      ) +
      bloom(62, 228, 0.97) +
      bloom(83, 241, 0.57, "#ffb8ba") +
      shine(224, 59, 12, "#f69743") +
      shine(45, 180, 8, "#ffa65b")
    );
  }
  function snowman() {
    return (
      hill() +
      shadow(251) +
      at(
        157,
        188,
        1,
        0,
        line("M-35-9L-91-46m15 10-4-22M32-3L96-46m-15 10 5-23", "#784355", 6) +
          oval(0, 8, 58, 56, "url(#frost)") +
          dot(0, 12, 5, ink) +
          dot(0, 33, 5, ink) +
          at(
            0,
            -63,
            1,
            7,
            dot(0, 0, 49, "url(#frost)") +
              eyes(ink, true) +
              path("M-4 5L26 11 0 14Q-9 12-4 5", "#ff853d") +
              path("M-48-20Q-58-86-8-74Q43-70 47-20Z", "#d3294c") +
              line("M-41-39Q0-54 41-39", cream, 6) +
              box(-56, -36, 110, 23, 11, red) +
              dot(-42, -73, 17, cream),
          ) +
          move(
            "flutter",
            path("M-21-20Q-51-35-88 3L-73 27Q-47-10-18 2", "#ba2048") + line("M-77-2l14 16", cream, 5),
          ) +
          path("M-45-30Q0-13 43-30Q53-19 44-9Q0 10-44-9Q-55-18-45-30", red) +
          line("M21-22L17-5M31-24 27-7", cream, 4),
      ) +
      shine(246, 62, 11)
    );
  }
  const moon = (x, y, s) => at(x, y, s, -17, path("M-3-93A94 94 0 1 0 93 9C20 69-69-27-3-93", "url(#gold)"));
  function bunnies() {
    return (
      halo(148, 130, 146) +
      move("drift", cloud(35, 187, 0.8, "#afa0e1") + cloud(286, 219, 1, "#e2cbff")) +
      move(
        "float",
        moon(154, 141, 1.19) +
          at(132, 193, 0.72, 7, oval(0, 5, 40, 42, light) + at(0, -34, 1, 0, pet("rabbit", light))) +
          at(194, 197, 0.72, -8, oval(0, 5, 40, 42, "#ffe2d6") + at(0, -34, 1, 0, pet("rabbit", "#ffe2d6"))) +
          heart(166, 71, 0.55, "#ff7694"),
      ) +
      shine(254, 82, 16) +
      shine(89, 101, 12) +
      shine(205, 37, 8) +
      star(151, 57, 6) +
      cloud(62, 244, 0.84, "#dbc7ff")
    );
  }
  function hat(x, y, s) {
    return at(
      x,
      y,
      s,
      9,
      path("M-46 0Q-20-94 68-24Q25-31 42 0", red) + box(-49, -6, 96, 18, 8, light) + dot(66, -23, 14, light),
    );
  }
  function lights(x, y, s, angle) {
    return at(
      x,
      y,
      s,
      angle,
      line("M-73-12Q0 44 73-12", "#311c39", 2.5) +
        many(9, (i) => {
          let a = i * 17 - 68,
            b = 16 - a * a * 0.0052;
          return move("glow", halo(a, b, 18) + dot(a, b + 2, 4.5, [cream, gold, "#fe9082"][i % 3]), 0.53 * i);
        }),
    );
  }
  function garland() {
    return (
      shadow(251) +
      at(
        160,
        169,
        1,
        0,
        rim(oval(0, 24, 51, 55, "#39364b"), "#211d37") +
          line("M34 56Q102 85 92 19", "#262038", 17) +
          at(0, -35, 1.27, -7, move("sway", pet("cat", "#39364b", true) + hat(-3, -34, 0.93))) +
          lights(0, 9, 1, -12) +
          lights(0, 31, 1, 13) +
          paw(-31, 11, "#39364b") +
          paw(34, 11, "#39364b") +
          paw(22, 74, "#39364b") +
          paw(-22, 74, "#39364b"),
      ) +
      lights(160, -20, 2.4, 0) +
      shine(64, 86, 10) +
      shine(240, 166, 12)
    );
  }
  function balloon() {
    return (
      move("drift", cloud(41, 104, 0.87) + cloud(294, 173, 1.25) + cloud(240, 74, 0.56)) +
      move(
        "float",
        line("M125 151l22 59m48-59-22 59M160 153v60", "#9f5a53", 2.5) +
          heart(160, 112, 4.12, "url(#ruby)") +
          path(
            "M160 70Q114 42 131 103L160 182Q120 139 106 103Q84 37 160 70M160 70Q206 42 189 103L160 182Q200 139 214 103Q236 37 160 70",
            "#ffd3bc",
          ) +
          box(137, 206, 46, 34, 8, "#ab5145") +
          box(133, 204, 54, 10, 4, "#ef9862") +
          line("M141 222h38M141 230h38", "#e88656", 3) +
          heart(160, 222, 0.46, light),
      ) +
      cloud(45, 233, 1.26) +
      cloud(264, 241, 0.78) +
      shine(70, 174, 10) +
      shine(227, 45, 9)
    );
  }
  function house(x, y, s) {
    return at(
      x,
      y,
      s,
      0,
      box(-58, -75, 116, 76, 3, "#8b4044") +
        box(30, -123, 19, 44, 2, "#a95253") +
        path("M-67-71L0-127 69-71Z", "#ad5252") +
        line("M-71-66L0-129 71-66", "#d4e4ff", 19) +
        line("M-71-72L0-135 71-72", light, 13) +
        box(-14, -49, 28, 49, 6, "#452943") +
        dot(7, -23, 2, gold) +
        move(
          "glow",
          pair(
            box(-49, -49, 26, 32, 1, gold) +
              halo(-36, -33, 31) +
              line("M-36-49v32M-49-33h26", "#793441", 2.6),
          ) +
            dot(0, -84, 11, cream) +
            halo(0, -84, 24),
        ) +
        line("M-58-5Q0 0 58-5", light, 10),
    );
  }
  function cottage() {
    return (
      path("M0 120L78 62 142 175 241 81 320 136V270H0Z", "#4d618e") +
      hill(true) +
      dot(91, 64, 23, cream) +
      halo(91, 64, 53) +
      many(3, (i) => move("smoke", dot(196, 92, 9, "#f2dfeb99"), i * 1.1)) +
      house(160, 221, 0.98) +
      fir(62, 235, 1.17, "#125671", true) +
      fir(259, 237, 1.42, "#18516a", true) +
      path("M148 220Q211 234 164 247Q146 255 227 276Q98 268 138 249Q183 233 148 220", "#fffaf0")
    );
  }
  function bouquet() {
    const tulip = (x, y, s, a, c) =>
      at(
        x,
        y,
        s,
        a,
        path("M0 0Q-26 0-19-40L-9-33 0-48 11-31 20-40Q26 0 0 0", c) +
          path("M0 0Q-18 0-19-40Q0-26 0 0", "#ffffff44") +
          path("M0 0Q-3-22 20-40Q26 0 0 0", "#96204940"),
      );
    return (
      shadow(253, 69) +
      move(
        "sway",
        at(
          160,
          194,
          1,
          0,
          path("M-91-74L-6-127 90-74 26 54-22 54Z", "#ffcb97") +
            pair(leaf(-41, -31, 2, -44) + leaf(-38, -69, 1.46, -34, "#81ad70") + leaf(-3, -93, 1.33, -19)) +
            tulip(-53, -63, 1, -29, "#ed4069") +
            tulip(52, -66, 1, 28, "#ff845f") +
            tulip(-24, -88, 1.1, -13, "#ff7587") +
            tulip(19, -86, 1.17, 10, "#d92151") +
            tulip(-9, -47, 1.43, 4, "#ff5269") +
            bloom(30, -58, 0.82) +
            bloom(-39, -45, 0.65) +
            bloom(-57, -98, 0.39) +
            bloom(57, -109, 0.52) +
            path("M-93-77L24-19 35 59-26 52Z", "#fff8e4") +
            path("M94-77L-33-14-26 52 21 55Z", "#ffe2c0") +
            pair(line("M0 11C-72 27-27-34 0 11Q-26 19-30 47", red, 7)) +
            dot(0, 11, 9, "#ca214d"),
        ),
      ) +
      shine(257, 89, 13) +
      shine(69, 182, 12)
    );
  }
  function globe() {
    return (
      shadow(254) +
      dot(160, 134, 100, "#d4f7ff") +
      dot(160, 134, 94, "#6ea5d4") +
      oval(160, 188, 73, 30, light) +
      house(149, 184, 0.59) +
      fir(206, 184, 0.66, "#226875", true) +
      fir(100, 179, 0.43, "#246677", true) +
      rim(dot(160, 134, 97, "#eaffff1f"), light, 4) +
      line("M84 113Q95 70 138 59", "#fff9efbd", 9) +
      line("M227 166q12-22 9-40", "#fff9ef88", 6) +
      path("M99 208H221L242 247H78Z", "#aa4a54") +
      box(75, 239, 170, 15, 7, "#88324e") +
      box(92, 203, 136, 11, 5, gold) +
      heart(160, 226, 0.53, cream) +
      shine(86, 92, 16) +
      shine(245, 174, 11)
    );
  }
  function teddy() {
    return (
      shadow(248) +
      at(
        160,
        182,
        1,
        0,
        rim(oval(0, 8, 66, 59, "#b96846")) +
          at(0, -54, 1.52, 0, move("sway", pet("bear", "#d88d58", true))) +
          move("pulse", heart(0, 18, 2.52, "url(#ruby)")) +
          pair(
            at(-58, 7, 1, 23, rim(oval(0, 0, 16, 24, "#db885c"))) +
              at(-52, 50, 1, -18, rim(oval(0, 0, 22, 25, "#d88d58")) + oval(0, 3, 14, 16, "#ffc090")),
          ),
      ) +
      move("float", heart(64, 97, 0.75, red, -20) + heart(256, 165, 0.6, red, 19)) +
      shine(249, 80, 10) +
      shine(71, 197, 13)
    );
  }
  function penguin() {
    return (
      hill() +
      shadow(251) +
      at(
        160,
        171,
        1,
        0,
        move(
          "sway",
          oval(-27, 72, 25, 11, "#ff9434") +
            oval(27, 72, 25, 11, "#ff9434") +
            oval(0, 0, 66, 80, "#252843") +
            oval(0, 21, 52, 54, light) +
            pair(oval(24, -20, 31, 34, light)) +
            at(0, -15, 1, 0, eyes(ink, false)) +
            path("M-12-9Q0-20 12-9L0 0Z", "#ff993e") +
            pair(at(-67, 15, 1, 28, oval(0, 0, 14, 35, "#252843"))) +
            path("M-64 4Q0 21 64 4L66 25Q0 43-66 25Z", "#e02d4d") +
            at(35, 42, 1, -19, box(-10, -25, 20, 61, 3, red) + line("M-9 24H9M-9 15H9", cream, 5)) +
            at(-5, -63, 1.22, -9, hat(0, 0, 1)),
        ),
      ) +
      shine(67, 77, 11)
    );
  }
  function swans() {
    return (
      dot(160, 134, 93, "#fff4c4") +
      path("M0 172Q120 139 320 178V352H0Z", "#fac0ae") +
      move(
        "drift",
        many(13, (i) => box((i * 71) % 282, 178 + 7 * i, 15 + i * 3, 3, 2, "#fff3c8")),
      ) +
      move(
        "float",
        at(
          160,
          198,
          1,
          0,
          pair(
            line("M-67-11C-92-54-29-61-32-82Q-33-100-15-90", light, 20) +
              path("M-126-30Q-99-9-64-21Q-13-37-15 0C-17 42-112 28-126-30", light) +
              path("M-103-19Q-81-7-47-10Q-20-8-44 10Q-79 22-103-19", "#ffe6db") +
              path("M-9-94L-1-77-16-85Z", "#e27649") +
              dot(-18, -92, 2.5, ink),
          ),
        ),
      ) +
      heart(160, 157, 0.67, "#e93562") +
      shine(160, 75, 13, light) +
      shine(71, 200, 9) +
      shine(220, 227, 10)
    );
  }
  function mug(c, winter) {
    return (
      shadow(244) +
      at(
        156,
        188,
        1,
        0,
        line("M58-25C135-67 125 35 59 28", c, 19) +
          path("M-73-48H73V0Q70 58 0 58Q-70 58-73 0Z", c) +
          line("M-60-26V-7Q-60 12-51 21", "#ffffff77", 6) +
          oval(0, -48, 73, 17, cream) +
          oval(0, -46, 65, 12, "#6b3540") +
          (winter
            ? line("M35-49L58-115Q69-137 82-112L79-104", cream, 13) +
              line("M41-70l11 6M49-92l11 5M58-116l10 6M78-117l9-4", red, 7) +
              oval(-13, -59, 45, 16, light) +
              oval(-16, -73, 34, 14, light) +
              oval(-12, -85, 20, 11, light) +
              dot(-22, -94, 8, red) +
              many(8, (i) => at(0, 2, 1, i * 45, line("M0 0V-33M-6-27L0-21 6-27", cream, 3)))
            : pair(at(-25, -59, 0.68, -12, box(-32, -32, 64, 54, 12, cream) + eyes(ink, false))) +
              heart(0, 4, 0.9, cream)) +
          move("float", heart(-38, -118, 0.55, red, -13) + heart(7, -137, 0.37, red, 12)),
      )
    );
  }
  function cocoa() {
    return hill() + mug("#c72847", true) + shine(64, 89, 13);
  }
  function coffee() {
    return (
      mug("#f87479", false) +
      bloom(73, 228, 0.95) +
      bloom(97, 242, 0.5) +
      shine(230, 90, 13) +
      shine(54, 159, 9)
    );
  }
  function cosmos() {
    return (
      halo(160, 138, 145) +
      move(
        "spin",
        at(
          160,
          136,
          1,
          -27,
          rim(oval(0, 0, 136, 63, "none"), "#ffd9db88", 2) +
            dot(134, 11, 13, gold) +
            dot(-134, -11, 9, "#92eeff"),
        ),
      ) +
      move(
        "float",
        dot(160, 139, 80, "url(#planet)") +
          at(160, 144, 1, -27, path("M-131 1Q0 52 131 1Q112 32 0 32Q-108 32-131 1", "#ffd4ac")) +
          heart(160, 120, 1.16, "#fff4e2"),
      ) +
      shine(66, 98, 14) +
      shine(230, 210, 14) +
      shine(259, 74, 10) +
      shine(110, 237, 7)
    );
  }
  function clock() {
    const fire = (x, y, s, c) =>
      at(
        x,
        y,
        s,
        0,
        move(
          "burst",
          many(14, (i) => at(0, 0, 1, (i * 360) / 14, line("M0 19L0 43", c, 2) + dot(0, 53, 2.7, c))),
          x / 40,
        ),
      );
    return (
      fire(252, 90, 1, gold) +
      fire(52, 69, 0.79, "#ff8992") +
      fire(48, 213, 0.77, "#b6f1e4") +
      halo(160, 152, 130) +
      dot(160, 152, 94, "url(#gold)") +
      dot(160, 152, 86, "#34233e") +
      at(
        160,
        152,
        1,
        0,
        many(60, (i) => at(0, 0, 1, i * 6, line(i % 5 ? "M0-76V-72" : "M0-78V-63", cream, i % 5 ? 1 : 4))) +
          line("M0 0L-10-47", gold, 6) +
          move("tick", line("M0 0V-62", cream, 4)) +
          dot(0, 0, 8, gold) +
          heart(0, 38, 0.51),
      ) +
      shine(219, 84, 12) +
      shine(81, 201, 14)
    );
  }
  function fox() {
    return (
      halo(160, 131, 140) +
      move("drift", cloud(254, 193, 1.19, "#e0beee") + cloud(66, 222, 0.95, "#f5d6e4")) +
      at(
        160,
        155,
        1,
        0,
        at(0, 4, 1.09, -14, moon(0, 0, 1)) +
          move(
            "breathe",
            oval(24, 18, 66, 52, "#eb6838") +
              at(
                -36,
                -9,
                1,
                9,
                pair(
                  path("M0 17L-48-62Q-64-42-55-1Z", "#d95034") + path("M-38-25L-47-50-49-23Z", "#ffad86"),
                ) +
                  path("M-64 10Q0-98 64 10Q0 70-64 10", "#ff8246") +
                  pair(path("M-62 9Q-19-2 0 33Q-28 37-62 9", cream)) +
                  eyes(ink, true) +
                  oval(0, 12, 6, 4, ink),
              ) +
              path("M-13 34Q69 61 94-29Q121 60 17 74Q-29 70-61 36Z", "#ff944e") +
              path("M-62 36L5 35-5 41 12 50 0 57 20 74Q-33 75-62 36", cream),
          ),
      ) +
      heart(161, 78, 0.68) +
      shine(245, 87, 12) +
      shine(51, 105, 14)
    );
  }
  function ginger() {
    return (
      shadow(253) +
      at(
        158,
        157,
        1,
        -8,
        move(
          "sway",
          path(
            "M-30-31L-77-40C-109-46-111-6-82 0L-42 12-64 67C-72 99-34 104-22 85L0 55 22 85C34 104 72 99 64 67L42 12 82 0C111-6 109-46 77-40L30-31Z",
            "#c87538",
          ) +
            dot(0, -54, 57, "#d78844") +
            rim(dot(0, -54, 49, "none"), cream, 4) +
            at(0, -55, 1.2, 0, eyes(ink, false)) +
            pair(
              line("M-75-36Q-59-26-73-18Q-80-9-66 1M-53 53Q-45 67-35 56Q-28 49-18 67", cream, 5) +
                path("M0-1Q-41-26-29 12Q-25 16 0-1", "#c92041"),
            ) +
            dot(0, -2, 8, red) +
            dot(0, 21, 8, "#1d7b6e") +
            dot(0, 45, 8, red),
        ),
      ) +
      shine(48, 82, 12) +
      shine(253, 191, 12)
    );
  }
  function bauble() {
    return (
      many(10, (i) =>
        at(
          i % 2 ? 323 : -3,
          3 + Math.floor(i / 2) * 15,
          1,
          i % 2 ? 128 : -128,
          many(12, (j) => at(0, j * 7, 1, 0, pair(line("M0 0L-19 23", j % 2 ? "#4a9778" : "#33745c", 4)))),
        ),
      ) +
      line("M160 0V68", gold, 3) +
      move(
        "swing",
        at(
          160,
          163,
          1,
          0,
          box(-19, -102, 38, 25, 4, gold) +
            dot(0, 0, 83, "url(#ruby)") +
            pair(line("M0-95C-75-104-32-160 0-95Q-2-75-47-61", "url(#gold)", 9)) +
            line("M-63-23Q-58-43-42-51", "#ffd7ba", 8) +
            many(8, (i) =>
              at(
                0,
                0,
                1,
                i * 45,
                line("M0 0V-48M-11-40L0-28 11-40M-8-22L0-15 8-22", cream, 3.8) + dot(0, -56, 3, cream),
              ),
            ) +
            dot(0, 0, 9, gold),
        ),
      ) +
      shine(222, 108, 11) +
      shine(83, 188, 15)
    );
  }
  const cards = [
    [
      "cats",
      "Мурчим вдвоём",
      "С тобой теплее",
      "#ffcede",
      "#ffe4df",
      "#9c2a51",
      kittens,
      "Люблю наши тихие вечера, когда можно ничего не говорить и просто обнимать тебя. Давай сегодня устроим ещё один такой вечер?",
    ],
    [
      "tree",
      "Ёлка желаний",
      "С Новым годом!",
      "#101e50",
      "#596ba1",
      "#273863",
      pine,
      "Пусть под ёлкой найдётся то, о чём ты мечтаешь. А я загадаю побольше времени вместе.",
    ],
    [
      "mail",
      "Письмо с цветами",
      "Только для тебя",
      "#ffe5b8",
      "#fff1d9",
      "#b53940",
      envelope,
      "Иногда я улыбаюсь посреди дня просто потому, что вспоминаю тебя. Сегодня это случилось уже трижды.",
    ],
    [
      "snowman",
      "Снежный привет",
      "Загадай желание",
      "#86c5e1",
      "#eefbff",
      "#225079",
      snowman,
      "Лови снежинку на ладонь и загадывай самое заветное желание! Пусть в новом году оно исполнится.",
    ],
    [
      "rabbits",
      "Лунные зайцы",
      "До луны и обратно",
      "#594389",
      "#aa90df",
      cream,
      bunnies,
      "Если вечером увидишь луну, знай, что я тоже смотрю на неё и думаю о тебе.",
    ],
    [
      "lights",
      "Кот в гирлянде",
      "Мяу, Новый год!",
      "#840e32",
      "#d63247",
      cream,
      garland,
      "Хочу, чтобы в новом году путались только гирлянды, а всё остальное легко складывалось. Обнимаю!",
    ],
    [
      "balloon",
      "Выше облаков",
      "Ты — моё небо",
      "#ff9f91",
      "#ffe6cb",
      "#9b3949",
      balloon,
      "С тобой мне хочется строить смелые планы. Давай выберем на карте место, где мы ещё не были, и однажды туда отправимся.",
    ],
    [
      "home",
      "Домик в горах",
      "Уютного года!",
      "#153058",
      "#6e9bbc",
      "#203956",
      cottage,
      "Пусть дома пахнет мандаринами и хвоей, а за столом всегда будет место тем, кого ты любишь.",
    ],
    [
      "tulips",
      "Охапка нежности",
      "Вместо тысячи слов",
      "#e6d4fb",
      "#fff1f4",
      "#742c56",
      bouquet,
      "Посылаю тебе целую охапку цветов. По одному за каждый маленький повод, по которому я тебя люблю.",
    ],
    [
      "globe",
      "Снежный шар",
      "Время чудес",
      "#32608b",
      "#76b8ce",
      cream,
      globe,
      "Встряхни этот снежный шар в воображении. Пока кружится снег, я желаю тебе маленького чуда в каждый из двенадцати месяцев.",
    ],
    [
      "bear",
      "Мишка с сердцем",
      "Обнимаю крепко",
      "#ffcfac",
      "#ffead0",
      "#983d36",
      teddy,
      "Сохрани это письмо до дня, когда захочется обняться, а я буду далеко. И помни, я всегда на твоей стороне.",
    ],
    [
      "penguin",
      "Полярный друг",
      "Тёплой зимы!",
      "#9ddacb",
      "#c9f9e3",
      "#24606c",
      penguin,
      "Даже в самый морозный день пусть найдутся тёплые варежки, горячий чай и тот, с кем хочется гулять до темноты.",
    ],
    [
      "swans",
      "Лебеди на закате",
      "Ты и я",
      "#ff9988",
      "#ffd9b2",
      "#913242",
      swans,
      "Люблю встречать с тобой закаты. Но ещё больше люблю знать, что завтра нам снова просыпаться вместе.",
    ],
    [
      "cocoa",
      "Зимнее какао",
      "Сладких праздников!",
      "#b9c9f8",
      "#f4e3fa",
      "#473762",
      cocoa,
      "Желаю какао с зефирками, смешных фильмов под пледом и хотя бы одного утра без будильника. С Новым годом!",
    ],
    [
      "planet",
      "Сердце на орбите",
      "Моя вселенная",
      "#1c1649",
      "#694487",
      cream,
      cosmos,
      "Как же здорово, что на целой огромной планете наши дороги однажды пересеклись. Я люблю тебя.",
    ],
    [
      "clock",
      "За минуту до боя",
      "Счастья в новом году!",
      "#161631",
      "#523451",
      cream,
      clock,
      "Перед самым боем курантов вспомни, сколько всего у тебя получилось за год. Я очень тобой горжусь!",
    ],
    [
      "cups",
      "Утро на двоих",
      "Доброе утро!",
      "#ffd7ce",
      "#fff4e9",
      "#b33446",
      coffee,
      "Просыпайся, моё счастье. Я бы сейчас сварил нам кофе и ещё пять минут просто держал тебя за руку.",
    ],
    [
      "cookie",
      "Пряничный друг",
      "Радости и смеха!",
      "#11574e",
      "#35957a",
      cream,
      ginger,
      "В новом году желаю чаще смеяться до слёз, пробовать новые рецепты и без всякого повода звать друзей на чай.",
    ],
    [
      "fox",
      "Сонный лисёнок",
      "Сладких снов",
      "#663a73",
      "#e898ac",
      cream,
      fox,
      "Пусть сегодня тебе приснится наш самый счастливый день. Целую в нос и укрываю одеялом.",
    ],
    [
      "ornament",
      "Рубиновый шар",
      "Пусть всё сбудется!",
      "#142d39",
      "#205756",
      cream,
      bauble,
      "Пусть любимые игрушки снова украсят ёлку, а к хорошим семейным традициям в новом году добавится ещё одна.",
    ],
  ].map(([id, name, title, top, bottom, color, scene, message], i) => ({
    id,
    name,
    title,
    top,
    bottom,
    color,
    scene,
    message,
    type: i % 2 ? "winter" : "love",
  }));
  let serial = 0;
  function art(card, mini = false) {
    const key = "pc" + ++serial + "-";
    const gradient = (id, a, b) =>
      `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    const defs =
      gradient("sky", card.top, card.bottom) +
      gradient("snow", "#dcecff", "#fff") +
      gradient("ruby", "#ff6f76", "#cf123e") +
      gradient("frost", "#fff", "#c5e1fc") +
      gradient("pine", "#126356", "#0f403e") +
      gradient("gold", "#fff4a8", "#ffb142") +
      gradient("planet", "#ffb1b8", "#ac4e94") +
      '<radialGradient id="halo"><stop stop-color="#fff5bf" stop-opacity=".85"/><stop offset="1" stop-color="#ffe395" stop-opacity="0"/></radialGradient>';
    const winter = card.type === "winter";
    const bits = many(mini ? 10 : 29, (i) => {
      const x = (i * 127 + 11) % 320,
        y = (37 + i * 83) % 350;
      return dot(x, y, 1 + (i % 3) * 0.55, "#ffffff8a") + (i % 4 ? "" : star(x, y, 5 + (i % 4), "#fff9e2b3"));
    });
    const particles = mini
      ? ""
      : many(winter ? 16 : 7, (i) => {
          const x = (i * 79 + 19) % 320;
          return move(
            winter ? "fall" : "rise",
            winter
              ? dot(x, -6, 1.4 + (i % 4) * 0.7, "#fffe")
              : heart(x, 370, 0.18 + 0.08 * (i % 4), "#ff799899", i * 21 - 44),
            i * 2.39,
          );
        });
    const title =
      `<text x="160" y="302" text-anchor="middle" fill="${card.color}" font-size="${Math.min(33, 510 / card.title.length)}" font-family="Marck, cursive">${card.title}</text>` +
      at(
        160,
        324,
        0.4,
        0,
        pair(line("M-30 0Q-69-5-103 0", card.color, 2.4)) +
          (winter ? star(0, 0, 15, card.color) : heart(0, 0, 0.7, card.color)),
      );
    return `<svg class="art" role="img" aria-label="${card.title}" viewBox="0 0 320 352" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}</defs>${box(0, 0, 320, 352, 0, "url(#sky)") + bits + card.scene() + particles + (mini ? "" : title)}</svg>`
      .replaceAll('id="', 'id="' + key)
      .replaceAll("url(#", "url(#" + key);
  }
  return { cards, art, find: (id) => cards.find((c) => c.id === id) };
})();
