// public/canvas.js
// Canvas stroke engine with images support.

export function makeCanvas(el, getTool, getSize) {
  const ctx = el.getContext("2d");

  let strokes = [];
  let images = [];
  let current = null;
  let drawing = false;

  let draggingImage = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  function colorFor(tool) {
    if (tool === "highlighter") return "rgba(255,255,0,0.5)";
    if (tool === "eraser") return "#ffffff";
    return "#111827";
  }

  function pos(evt) {
    const r = el.getBoundingClientRect();
    const isTouch = evt.touches && evt.touches.length > 0;
    let cx;
    let cy;
    if (isTouch) {
      cx = evt.touches[0].clientX - r.left;
      cy = evt.touches[0].clientY - r.top;
    } else {
      cx = evt.clientX - r.left;
      cy = evt.clientY - r.top;
    }
    return { x: cx, y: cy };
  }

  function hitTestImage(x, y) {
    let i = images.length - 1;
    while (i >= 0) {
      const im = images[i];
      if (x >= im.x && x <= im.x + im.w && y >= im.y && y <= im.y + im.h) {
        return im;
      }
      i = i - 1;
    }
    return null;
  }

  function begin(evt) {
    const tool = getTool();
    const p = pos(evt);

    if (tool === "image") {
      const hit = hitTestImage(p.x, p.y);
      if (hit) {
        draggingImage = hit;
        dragOffsetX = p.x - hit.x;
        dragOffsetY = p.y - hit.y;
      }
      return;
    }

    drawing = true;
    current = {
      tool: tool,
      color: colorFor(tool),
      size: Number(getSize()),
      points: [[p.x, p.y]],
    };
    redraw();
  }

  function move(evt) {
    const tool = getTool();
    const p = pos(evt);

    if (tool === "image") {
      if (draggingImage) {
        draggingImage.x = p.x - dragOffsetX;
        draggingImage.y = p.y - dragOffsetY;
        redraw();
      }
      return;
    }

    if (!drawing) return;
    current.points.push([p.x, p.y]);
    redraw();
  }

  function end() {
    const tool = getTool();
    if (tool === "image") {
      draggingImage = null;
      return;
    }
    if (!drawing) return;
    drawing = false;
    strokes.push(current);
    current = null;
    redraw();
  }

  function redraw() {
    ctx.clearRect(0, 0, el.width, el.height);

    let ii = 0;
    while (ii < images.length) {
      const im = images[ii];
      if (im._img && im._img.complete) {
        ctx.drawImage(im._img, im.x, im.y, im.w, im.h);
      }
      ii = ii + 1;
    }

    const list = [];
    let i = 0;
    while (i < strokes.length) {
      list.push(strokes[i]);
      i = i + 1;
    }
    if (current) {
      list.push(current);
    }

    let j = 0;
    while (j < list.length) {
      const s = list[j];
      ctx.lineWidth = s.size;
      ctx.lineCap = "round";
      ctx.strokeStyle = s.color;
      ctx.beginPath();
      let k = 1;
      while (k < s.points.length) {
        ctx.moveTo(s.points[k - 1][0], s.points[k - 1][1]);
        ctx.lineTo(s.points[k][0], s.points[k][1]);
        k = k + 1;
      }
      ctx.stroke();
      j = j + 1;
    }
  }

  function loadHtmlImage(dataUrl, fitWidth) {
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = function () {
        let w = img.width;
        let h = img.height;
        const maxW = fitWidth;
        if (w > maxW) {
          const scale = maxW / w;
          w = Math.floor(w * scale);
          h = Math.floor(h * scale);
        }
        resolve({ img: img, w: w, h: h });
      };
      img.src = dataUrl;
    });
  }

  const api = {
    exportJSON: function () {
      const imgs = [];
      let i = 0;
      while (i < images.length) {
        const im = images[i];
        imgs.push({ dataUrl: im.dataUrl, x: im.x, y: im.y, w: im.w, h: im.h });
        i = i + 1;
      }
      return { strokes: strokes, images: imgs };
    },
    importJSON: function (j) {
      strokes = [];
      images = [];
      if (j && typeof j === "object") {
        if (Array.isArray(j.strokes)) {
          strokes = j.strokes;
        }
        if (Array.isArray(j.images)) {
          images = [];
          let i = 0;
          while (i < j.images.length) {
            const row = j.images[i];
            const dataUrl = row && row.dataUrl ? row.dataUrl : "";
            const x = row && typeof row.x === "number" ? row.x : 0;
            const y = row && typeof row.y === "number" ? row.y : 0;
            const w = row && typeof row.w === "number" ? row.w : 100;
            const h = row && typeof row.h === "number" ? row.h : 100;
            const im = new Image();
            im.src = dataUrl;
            images.push({ dataUrl: dataUrl, x: x, y: y, w: w, h: h, _img: im });
            i = i + 1;
          }
        }
      }
      redraw();
    },
    undo: function () {
      if (strokes.length > 0) {
        strokes.pop();
        redraw();
      } else if (images.length > 0) {
        images.pop();
        redraw();
      }
    },
    clear: function () {
      strokes = [];
      images = [];
      redraw();
    },
    addImageFromFile: async function (file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async function () {
        const dataUrl = reader.result;
        const loaded = await loadHtmlImage(dataUrl, Math.floor(el.width * 0.6));
        const obj = {
          dataUrl: dataUrl,
          x: 10,
          y: 10,
          w: loaded.w,
          h: loaded.h,
          _img: loaded.img,
        };
        images.push(obj);
        redraw();
      };
      reader.readAsDataURL(file);
    },
  };

  el.addEventListener("mousedown", begin);
  el.addEventListener("mousemove", move);
  window.addEventListener("mouseup", end);

  el.addEventListener("touchstart", function (e) {
    e.preventDefault();
    begin(e);
  });
  el.addEventListener("touchmove", function (e) {
    e.preventDefault();
    move(e);
  });
  el.addEventListener("touchend", function (e) {
    e.preventDefault();
    end(e);
  });

  return api;
}
