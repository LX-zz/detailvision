#!/bin/zsh
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p public/models
for car in hypercar wedge rally; do
  echo "Скачиваем CC BY 4.0: $car"
  curl -fL --retry 2 --connect-timeout 20 \
    "https://raw.githubusercontent.com/drcollect/collect-cars/main/models/full/${car}.glb" \
    -o "public/models/${car}.glb.part"
  mv "public/models/${car}.glb.part" "public/models/${car}.glb"
done
cat > public/models/EXTERNAL-CAR-CREDITS.txt <<'CREDITS'
Hypercar / Wedge / Rally-Raid 3D concept models
Source: https://github.com/drcollect/collect-cars
Author: drcollect
License: Creative Commons Attribution 4.0, https://creativecommons.org/licenses/by/4.0/
Downloaded as original uncompressed GLB models.
The material naming of external GLB assets may differ; adjust body material selection in src/components/CarModel.tsx if recoloring requires mapping.
CREDITS
echo 'Готово: 3 новых GLB-модели. Перезапусти Vite.'
