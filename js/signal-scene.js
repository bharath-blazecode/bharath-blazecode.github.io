// Art uses a small logical canvas. All sizes and positions are in pixel-art units.
export const height = 202;
export const floor = 155;
export const worldWidth = 1536;
export const platforms = [
  { x: 264, y: 131, width: 55 },
  { x: 460, y: 123, width: 66 },
  { x: 687, y: 127, width: 58 },
  { x: 917, y: 121, width: 76 },
  { x: 1192, y: 126, width: 57 },
  { x: 1380, y: 132, width: 61 }
];

export const packetLocations = platforms.map(platform => ({
  x: platform.x + platform.width / 2,
  y: platform.y - 20
}));

export const stations = [
  { x: 164, label: 'Signal station', accent: '#a4e5a1', description: 'Collect Windows event logs and follow the trail into Wazuh.' },
  { x: 379, label: 'Balance sensor', accent: '#f0d394', description: 'See how the team measured sway, reaction time and optional pulse.' },
  { x: 593, label: 'Quest journal', accent: '#d2b9ff', description: 'Take a look at a game built from lecture material.' },
  { x: 811, label: 'Rover bay', accent: '#8be0cb', description: 'Meet the Raspberry Pi rover and its offline voice controls.' },
  { x: 1045, label: 'Dispatch relay', accent: '#f5bb74', description: 'See how officers review a queue ranked by harm and account evidence.' },
  { x: 1291, label: 'Research sample', accent: '#edb0d4', description: 'Explore how I’m testing whether AI can assess cyber risk from evidence.' }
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

  function ground(camera, width, clock) {
    fill('#101f27', 0, floor, width, height - floor);
    const start = Math.floor(camera / 16) * 16;
    for (let x = start; x < camera + width; x += 16) {
      const n = x / 16;
      const left = x - camera;
      fill(n % 3 ? '#497469' : '#335c56', left, floor, 16, 3);
      fill(n % 2 ? '#29484a' : '#315458', left, floor + 3, 16, 9);
      fill('#162f3a', left + 1, floor + 13 + n % 3, 15, 10);
      fill('#25434b', left + 3, floor + 13 + n % 3, 8, 1);
      fill('#1c3641', left + 8, floor + 30, 9, 7);
      if (n % 4 === 2) {
        fill('#162f36', left + 3, floor - 5, 10, 5);
        fill('#79a277', left + 4, floor - 5, 2, 3);
        fill('#5c906e', left + 9, floor - 8 - (Math.floor(clock * 2 + n) % 2), 2, 7);
      }
    }

    for (const platform of platforms) {
      const left = platform.x - camera;
      fill('#779d81', left, platform.y, platform.width, 2);
      fill('#244651', left, platform.y + 2, platform.width, 7);
      fill('#3d6670', left + 4, platform.y + 4, platform.width - 8, 2);
      for (let offset = 8; offset < platform.width; offset += 16) {
        fill('#b7cb83', left + offset, platform.y + 5, 3, 1);
      }
    }

    const signal = Math.round(clock * 34);
    fill('#2c5055', 0, floor + 29, width, 1);
    for (let x = ((signal - camera) % 63 + 63) % 63; x < width; x += 63) {
      fill('#79d4b2', x, floor + 29, 5, 1);
    }
  }

  function surroundings(camera, width, clock) {
    for (let x = Math.floor(camera / 137) * 137; x < camera + width; x += 137) {
      const left = x - camera;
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
    const frame = Math.floor(clock * 9 + index * 2);
    const sway = Math.sin(clock * (index === 3 ? 1.75 : 2.5) + index);
    const driftX = index === 3 ? Math.round(sway * 17) : index === 1 ? Math.round(sway * 6) : 0;
    const driftY = index === 1 || index === 5 ? Math.round(sway * 3) : index === 2 ? Math.round(sway * 2) : 0;
    fill('#10292b', x - 22, floor - 2, 44, 2);
    if (landmarks.naturalWidth) {
      context.drawImage(landmarks, index * 48, 0, 48, 48, Math.round(x - 24 + driftX), floor - 45 + driftY, 48, 48);
    }

    if (index === 0) {
      // A patrol replies to proximity with a warm signal.
      const bug = x + 30 + Math.round(Math.sin(clock * 2) * 13);
      fill('#192a37', bug - 5, floor - 10, 11, 6);
      fill(nearby ? '#f6af72' : '#86c8a1', bug - 3, floor - 9, 7, 1);
      fill('#557c7d', bug - 3, floor - 3 - frame % 2, 2, 2);
      fill('#557c7d', bug + 2, floor - 3 - (frame + 1) % 2, 2, 2);
      fill(station.accent, x + 3, floor - 22 + frame % 4, 12, 1);
    } else if (index === 1 || index === 2 || index === 5) {
      diamond(x + 12 + Math.round(sway * 7), floor - 48 - frame % 6, station.accent);
      if (nearby) diamond(x - 18, floor - 38 - (frame + 3) % 8, '#f1ddaf');
    } else if (index === 3) {
      fill(station.accent, x + driftX + 6, floor - 35, 2, (frame % 5 === 0 ? 1 : 3));
    } else {
      fill(station.accent, x - 5, floor - 43, 9, frame % 7 < 3 ? 4 : 2);
      fill('#faf1bb', x - 9 + (frame * 3) % 18, floor - 21, 4, 2);
    }

    const labelY = floor - 63;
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
    packetLocations.forEach((packet, index) => {
      if (state.packets.has(index)) return;
      const left = packet.x - camera;
      const top = packet.y + Math.round(Math.sin(clock * 2 + index) * 2);
      fill('#142b36', left - 3, top - 3, 7, 7);
      diamond(left, top, '#92e8d2');
    });
    stations.forEach((station, index) => {
      if (Math.abs(station.x - (camera + width / 2)) < width / 2 + 65) {
        stationArt(station, index, clock, nearby === index, found.has(index), camera);
      }
    });
    const actorX = Math.round(x - camera);
    fill('#152831', actorX - 10, floor - 2, 20, 2);
    if (travelers.naturalWidth) {
      context.save();
      context.translate(actorX, Math.round(y));
      context.scale(facing, 1);
      context.drawImage(travelers, pose * 24, character === 'man' ? 32 : 0, 24, 32, -12, -32, 24, 32);
      context.restore();
    } else {
      fill('#aad88a', actorX - 4, y - 20, 8, 20);
    }

    // The ridge and the route lamps move with the observer, unlike the far hills.
    fill('#0c1b24', 0, height - 12, width, 12);
    for (let left = -(camera % 23); left < width; left += 23) {
      fill('#213940', left, height - 12, 20, 2);
    }
  };
}
