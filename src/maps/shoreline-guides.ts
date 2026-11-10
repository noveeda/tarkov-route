// 미션 ↔ 위키 사진 자동 매칭을 덮어쓰는 수동 표. 미션 id → 위키 갤러리 파일 이름(보여 줄 순서대로).
// 자동 매칭이 틀렸거나 "이 퀘스트의 사진"(대체)으로 끝난 미션을 위키 캡션으로 확인하고 여기에 적는다. 적은 미션은 exact로 본다.
// 위키 갤러리가 바뀌어 파일이 하나라도 없으면 build:guides가 경고하고 그 미션은 자동 규칙으로 돌아간다(2026-11-10 위키 기준).
// 주석의 캡션은 확인용이다.
export const SHORELINE_GUIDE_OVERRIDES: Record<string, string[]> = {
  // Colleagues: 갤러리 순서(리조트, 코티지, 부두)가 미션 순서(리조트, 부두, 코티지)와 다르다.
  '5edab7d3cc183c769d778bc5': ['2020-0.png'], // Health Resort → "Under the tail of the helicopter in front of the resort"
  '5edab8890880da21347b3826': ['17-11.png'], // pier → "In front of the office building at the pier"
  '5edab8e216d985118871ba18': ['18-39.png'], // cottages → "In the backyard of the locked cottage"
  // Eagle Eye: 미션 순서가 찾기 1, 디스크 2, 디스크 1, 찾기 2다.
  '5a3ba34286f7744eb240406a': ['Firstshorelineuav.png'], // first UAV crash site → "The first UAV …"
  '5a294f1686f774340c7b7e4a': ['Secondshorelineuav.png', 'SAS disk in drone.png'], // disk from the second drone → "The second UAV …", "Opened panel with disk"
  '5a27ffb186f774192932b3d5': ['Firstshorelineuav.png', 'SAS disk in drone.png'], // disk from the first drone → "The first UAV …", "Opened panel with disk"
  '5a3ba3b086f7745ab1081101': ['Secondshorelineuav.png'], // second UAV crash site → "The second UAV …"
  // Nostalgia: 미션 순서(앨범, 방)와 사진 순서(방 문, 앨범)가 반대다.
  '5d357e8786f7745b5e66a51a': ['Jaeger Photo Album.png'], // photo album → "Photo album in the bottom drawer"
  '5d357e0e86f7745b3f307c56': ['West Wing 303 Door.png', 'Vitamins1 Shoreline outdoor map.png'], // room → "Door to west wing room 303", 서관 지도
  // Needle in a Haystack: 미션 순서(공사장, 놀이터)와 사진 순서(놀이터, 공사장)가 반대다.
  '67a0bc8848d9d2cbd274ffd9': ['Needle in a Haystack Shoreline Construction.png'], // construction site → "The construction site"
  '67a0bc8ab12fe4b1baa60e4c': ['Needle in a Haystack Shoreline Playground.png'], // playground → "The playground"
  // Fishing Gear: 보트 사진 한 장을 세 미션이 같이 쓴다.
  '5a3ba11786f7742c9d4f5d29': ['FishingGear.png', 'Map Shorline-Fishing-Gear.png'], // locate the boat → "The wanted rowboat", 지도
  '5a27d81a86f774472a6e0456': ['FishingGear.png'], // stash body armor in the boat
  '5a27d85286f77448d82084e7': ['FishingGear.png'], // stash multitool in the boat
  // Wet Job - Part 2
  '5a3ba97386f77459df27d10e': ['WetJob2IslandMap.png', 'The house on the island with the weapon box in it.png'], // fishermen's dwelling → "Island location marked on map"
  '5a281efe86f7745bc42005cc': ['The house on the island with the weapon box in it.png'], // fishing table → "The fishing table next to the house"
  // Wet Job - Part 3: 차 사진 한 장을 두 미션이 같이 쓴다.
  '5a3baa2586f7745b791b72fa': ['WetJobPart3QuestLocation.png', 'Wet job part 3.png'], // locate the car → "The wanted car", 지도
  '6a5de9b9fee6abb95244f018': ['WetJobPart3QuestLocation.png'], // mark the car
  // I Need More Power
  '5a3ba62786f7742c9d4f5ee9': ['220EastGens.png'], // east wing → "220 east with generators"
  '5a3ba65f86f7743af1475f11': ['219WestGens.png', '220WestBalcony219.png'], // west wing → "219 west with generators", 발코니에서 본 219
  // Tarkov-Style Diplomacy
  '5edabb0b0c502106f869bc03': ['Surgery kit.png', 'PierOfficeBuilding.png', 'PierOfficeBuildingShorelineMap.png'], // surgery kit → "Surgery kit on top of the wardrobe", 건물, 지도
  '5edabbff0880da21347b382b': ['Ophtalmoscope.png', 'ShorelineLockedVillaBackEntrance.png', 'LockedVillaShorelineMap.png'], // ophthalmoscope → "Ophthalmoscope inside the potted plant", 빌라, 지도
  // Small Business - Part 3(쇼어라인 부분)
  '666733e0c62a5c652f3c4b45': ['ShorelineChurchInside.png', 'SmallBusinessPart3Church.png', 'SmallBusinessPart3ChurchMap.png'], // sunken village → "Stashing spot at the table", 교회, 지도
  '666733e3f2c2969cf600991b': ['Shorelineritualsite.png', 'HealthResortEastWingMarkedRoom.png', 'HealthResortEastWing.jpg'], // east wing → "Stashing spot at the bathtub", 방 지도, 동관 지도
};
