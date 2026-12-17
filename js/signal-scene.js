// Art uses a small logical canvas. All sizes and positions are in pixel-art units.
export const height = 202;
export const floor = 155;
export const worldWidth = 1536;
export const groundSections = [
  { x: 0, width: 311 }, { x: 360, width: 263 }, { x: 686, width: 245 },
  { x: 985, width: 212 }, { x: 1247, width: 289 }
].map(section => ({ ...section, y: floor }));

export const platforms = [
  { x: 203, y: 131, width: 49 }, { x: 263, y: 108, width: 43 },
  { x: 323, y: 88, width: 35 }, { x: 372, y: 65, width: 68 },
  { x: 479, y: 130, width: 45 }, { x: 544, y: 102, width: 69 },
  { x: 634, y: 120, width: 36 }, { x: 728, y: 127, width: 42 },
  { x: 863, y: 131, width: 56 }, { x: 936, y: 109, width: 34 },
  { x: 989, y: 106, width: 85 }, { x: 1106, y: 130, width: 48 },
  { x: 1206, y: 126, width: 32 }, { x: 1258, y: 104, width: 40 },
  { x: 1312, y: 79, width: 64 }, { x: 1397, y: 116, width: 61 }
];

export const coinLocations = platforms.flatMap((platform, index) => {
  const count = index % 3 === 0 ? 3 : 2;
  return Array.from({ length: count }, (_, slot) => ({
    x: platform.x + platform.width / 2 + (slot - (count - 1) / 2) * 12,
    y: platform.y - (count === 3 && slot === 1 ? 23 : 17)
  }));
});

export const stations = [
  { x: 164, y: 155, label: 'Signal station', accent: '#a4e5a1', description: 'Collect Windows event logs and follow the trail into Wazuh.' },
  { x: 414, y: 65, label: 'Balance sensor', accent: '#f0d394', description: 'See how the team measured sway, reaction time and optional pulse.' },
  { x: 581, y: 102, label: 'Quest journal', accent: '#d2b9ff', description: 'Take a look at a game built from lecture material.' },
  { x: 811, y: 155, label: 'Rover bay', accent: '#8be0cb', description: 'Meet the Raspberry Pi rover and its offline voice controls.' },
  { x: 1045, y: 106, label: 'Dispatch relay', accent: '#f5bb74', description: 'See how officers review a queue ranked by harm and account evidence.' },
  { x: 1347, y: 79, label: 'Research sample', accent: '#edb0d4', description: 'Explore how I’m testing whether AI can assess cyber risk from evidence.' }
];

function texture(path) {
  const image = new Image();
  image.src = new URL(path, import.meta.url).href;
  return image;
}

export function createScene(context) {
  const backdrop = texture('../assets/map/signal-district.webp');
  const landmarks = texture('../assets/map/signal-landmarks.png');
  const travelers = texture('../assets/map/signal-travelers.png');
  for (const image of [backdrop, landmarks, travelers]) image.addEventListener('load', () => repaint?.());
  let repaint;

  function fill(color, x, y, w, h) {
    context.fillStyle = color;
    context.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function diamond(x, y, color) {
    fill(color, x, y - 2, 1, 5);
    fill(color, x - 2, y, 5, 1);
  }

  function bricks(surface, camera, width, clock) {
    const left = surface.x - camera;
    const right = left + surface.width;
    if (right < 0 || left > width) return;
    const terrain = surface.y === floor;
    const depth = terrain ? height - floor : 14;
    fill(terrain ? '#132931' : '#352c2e', left, surface.y, surface.width, depth);
    const start = Math.max(0, Math.floor(-left / 15));
    for (let column = start; column * 15 < surface.width && left + column * 15 < width; column++) {
      const offset = column * 15;
      const span = Math.min(15, surface.width - offset);
      const x = left + offset;
      const variation = (column + surface.x) % 3;
      fill(terrain ? '#76a28a' : '#ebbc7e', x, surface.y, span, 2);
      fill(terrain ? '#426f62' : '#a87451', x, surface.y + 2, span, 3);
      fill(terrain ? '#345453' : variation ? '#a16a4b' : '#b78059', x + 1, surface.y + 6, span - 1, 7);
      if (span > 5) fill(terrain ? '#558176' : '#dca273', x + 2, surface.y + 6, span - 4, 1);
      if (terrain) {
        fill('#233f45', x + 2, surface.y + 16, span - 2, 10);
        fill('#2b5356', x, surface.y + 30, span, 1);
        if (variation === 0 && (Math.floor(clock * 3) + column) % 4 === 0) {
          fill('#80dfb1', x + 3, surface.y + 30, 5, 1);
        }
      }
    }
    if (!terrain) {
      fill('#cc9567', left, surface.y + 3, 1, 9);
      fill('#78504a', right - 1, surface.y + 4, 1, 9);
    }
  }

  function ground(camera, width, clock) {
    // The river shows between the banks. The surface becomes a safe reset below the frame.
    fill('#173d4b', 0, height - 19, width, 19);
    fill('#40707a', 0, height - 19, width, 1);
    for (let x = -((camera - clock * 13) % 21); x < width; x += 21) {
      fill('#649695', x, height - 15, 9, 1);
      fill('#315964', x + 8, height - 8, 7, 1);
    }
    for (const surface of [...groundSections, ...platforms]) bricks(surface, camera, width, clock);
  }

  function surroundings(camera, width, clock) {
    for (let x = Math.floor(camera / 137) * 137; x < camera + width; x += 137) {
      const left = x - camera;
      if (!groundSections.some(bank => x + 22 >= bank.x && x + 25 < bank.x + bank.width)) continue;
      const tall = 22 + (x % 17);
      fill('#15333a', left + 22, floor - tall, 3, tall);
      fill('#436e6d', left + 14, floor - tall, 19, 2);
      fill('#244a52', left + 26, floor - tall - 7, 2, 9);
      if (Math.floor(clock * 2 + x / 137) % 4 < 2) fill('#e1b56c', left + 26, floor - tall - 7, 2, 2);
      fill('#224344', left + 22, floor - 10, 10, 10);
    }
    for (let index = 0; index < 12; index++) {
      const x = ((index * 61 + Math.floor(clock * (3 + index % 3)) - camera * .37) % width + width) % width;
      const y = 65 + index * 5 + Math.round(Math.sin(index + clock * .65) * 4);
      fill(index % 3 ? '#5da397' : '#ebc87a', x, y, 1, 1);
    }
  }

  function stationArt(station, index, clock, nearby, found, camera) {
    const x = station.x - camera;
    const ledge = station.y;
    const frame = Math.floor(clock * 9 + index * 2);
    const sway = Math.sin(clock * (index === 3 ? 1.75 : 2.5) + index);
    const driftX = index === 3 ? Math.round(sway * 17) : index === 1 ? Math.round(sway * 6) : 0;
    const driftY = index === 1 || index === 5 ? Math.round(sway * 3) : index === 2 ? Math.round(sway * 2) : 0;
    fill('#10292b', x - 22, ledge - 2, 44, 2);
    if (landmarks.naturalWidth) {
      context.drawImage(landmarks, index * 48, 0, 48, 48, Math.round(x - 24 + driftX), ledge - 45 + driftY, 48, 48);
    }

    if (index === 0) {
      // A patrol replies to proximity with a warm signal.
      const bug = x + 30 + Math.round(Math.sin(clock * 2) * 13);
      fill('#192a37', bug - 5, ledge - 10, 11, 6);
      fill(nearby ? '#f6af72' : '#86c8a1', bug - 3, ledge - 9, 7, 1);
      fill('#557c7d', bug - 3, ledge - 3 - frame % 2, 2, 2);
      fill('#557c7d', bug + 2, ledge - 3 - (frame + 1) % 2, 2, 2);
      fill(station.accent, x + 3, ledge - 22 + frame % 4, 12, 1);
    } else if (index === 1 || index === 2 || index === 5) {
      diamond(x + 12 + Math.round(sway * 7), ledge - 48 - frame % 6, station.accent);
      if (nearby) diamond(x - 18, ledge - 38 - (frame + 3) % 8, '#f1ddaf');
    } else if (index === 3) {
      fill(station.accent, x + driftX + 6, ledge - 35, 2, (frame % 5 === 0 ? 1 : 3));
    } else {
      fill(station.accent, x - 5, ledge - 43, 9, frame % 7 < 3 ? 4 : 2);
      fill('#faf1bb', x - 9 + (frame * 3) % 18, ledge - 21, 4, 2);
    }

    const labelY = Math.max(3, ledge - 63);
    context.font = 'bold 9px monospace';
    context.textAlign = 'center';
    context.textBaseline = 'top';
    const label = station.name;
    const badgeWidth = Math.ceil(context.measureText(label).width) + 12;
    fill(nearby ? station.accent : '#132d37', x - badgeWidth / 2, labelY, badgeWidth, 16);
    fill(station.accent, x - badgeWidth / 2, labelY + 15, badgeWidth, 1);
    context.fillStyle = nearby ? '#162730' : '#f2eed8';
    context.fillText(label, Math.round(x), labelY + 3);

    if (found) diamond(x + badgeWidth / 2 + 6, labelY + 7, station.accent);
  }

  return function draw(state, onImageLoad) {
    repaint = onImageLoad;
    const { width, camera, clock, x, y, facing, pose, character, nearby, found } = state;
    context.imageSmoothingEnabled = false;
    fill('#162737', 0, 0, width, height);
    if (backdrop.naturalWidth) {
      const bgWidth = Math.max(width + 190, height * 3);
      const offset = (bgWidth - width) * camera / Math.max(1, worldWidth - width);
      context.drawImage(backdrop, -Math.round(offset), -16, bgWidth, height);
    }
    surroundings(camera, width, clock);
    ground(camera, width, clock);
    coinLocations.forEach((coin, index) => {
      if (state.coins.has(index)) return;
      const x = coin.x - camera;
      const y = coin.y + Math.round(Math.sin(clock * 3 + index) * 2);
      const span = [4, 3, 2, 3][Math.floor(clock * 6 + index) % 4];
      fill('#3d2a28', x - span, y - 4, span * 2 + 1, 10);
      fill('#b97737', x - span, y - 3, span * 2 + 1, 7);
      fill('#ffcd63', x - span + 1, y - 5, span * 2 - 1, 9);
      fill('#fff0a9', x - span + 1, y - 3, 1, 5);
      fill('#d58b40', x + span - 1, y - 2, 1, 4);
    });
    stations.forEach((station, index) => {
      if (Math.abs(station.x - (camera + width / 2)) < width / 2 + 65) {
        stationArt(station, index, clock, nearby === index, found.has(index), camera);
      }
    });
    const actorX = Math.round(x - camera);
    fill('#152831', actorX - 9, state.shadow - 1, 18, 1);
    if (travelers.naturalWidth) {
      context.save();
      context.translate(actorX, Math.round(y));
      context.scale(facing, 1);
      context.drawImage(travelers, pose * 32, character === 'man' ? 40 : 0, 32, 40, -16, -40, 32, 40);
      context.restore();
    } else {
      fill('#aad88a', actorX - 4, y - 20, 8, 20);
    }


  };
}
