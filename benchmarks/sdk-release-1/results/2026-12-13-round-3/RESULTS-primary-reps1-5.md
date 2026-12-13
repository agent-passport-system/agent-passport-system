# Round results: out/round-3

Host: Apple M3, Darwin arm64 (redacted-host). Runner commit d9988ebc87f286b5e8e024002e364939c13e4b12. 5 repetitions. Eligible: true.

Started 2026-12-13T02:00:35Z, 20 timing processes, first 2026-12-13T02:12:20Z, last ended 2026-12-13T03:21:50Z.

TypeScript, agent-passport-system 9.0.5 (npm): clock read pair median 41.0 ns, timer step 41.0 ns, empty operation median 41.0 ns.
Python, agent-passport-system 5.0.1 (PyPI): clock read pair median 41.0 to 42.0 ns, timer step 41.0 ns, empty operation median 83.0 ns.

## TypeScript, agent-passport-system 9.0.5 (npm), prepared objects

Per call, microseconds. Ranges are over the repetitions. p99 only where a repetition has at least 1,000 samples. First use is one observation per measured instance.

| Point | Samples per repetition | Median | p95 | p99 | First use median (n) | GC events per repetition |
|---|---|---|---|---|---|---|
| o1a | 43716 | 67.29 to 67.88 | 69.42 to 70.96 | 74.29 to 76.71 | 68.92 to 69.13 (64) | 0 |
| o1b-intent | 9153 | 303.88 to 305.25 | 315.83 to 321.71 | 394.96 to 414.04 | 305.79 to 308.00 (64) | 140 |
| o1b-decision | 9365 | 317.25 to 318.92 | 329.88 to 340.29 | 405.38 to 441.63 | 317.54 to 320.75 (64) | 122 to 130 |
| o1b-result | 9512 | 312.33 to 313.71 | 319.83 to 329.04 | 344.17 to 368.33 | 313.67 to 316.33 (64) | 76 to 77 |
| o2-d1-valid | 9106 | 327.04 to 330.46 | 338.75 to 351.50 | 384.67 to 504.96 | 329.08 to 331.63 (64) | 85 |
| o2-d2-valid | 4568 | 651.25 to 655.42 | 672.46 to 683.71 | 775.08 to 807.63 | 652.96 to 657.17 (64) | 83 to 84 |
| o2-d4-valid | 2293 | 1298.96 to 1307.50 | 1334.96 to 1361.17 | 1434.46 to 1454.88 | 1304.54 to 1328.25 (64) | 83 |
| o2-d8-valid | 1152 | 2596.50 to 2619.04 | 2709.92 to 2762.71 | 2742.46 to 2863.50 | 2609.38 to 2620.96 (64) | 83 |
| o2-d16-valid | 1000 | 5206.75 to 5210.96 | 5416.58 to 5439.17 | 5473.00 to 5564.17 | 5182.04 to 5236.08 (64) | 72 |
| o2-d4-g10-valid | 2239 | 1333.29 to 1341.13 | 1364.08 to 1390.42 | 1564.21 to 1590.71 | 1336.75 to 1346.63 (64) | 42 |
| o2-d4-revoked | 1839 | 1620.00 to 1630.21 | 1660.79 to 1682.63 | 1866.58 to 1884.54 | 1620.46 to 1631.96 (64) | 41 |
| o2-d4-badsig | 2402 | 1238.04 to 1243.42 | 1268.29 to 1281.58 | 1455.08 to 1479.13 | 1240.00 to 1251.96 (64) | 39 |
| o2-d16-g10-valid | 1000 | 5320.42 to 5351.88 | 5524.00 to 5575.92 | 5574.33 to 5657.25 | 5334.92 to 5383.46 (16) | 75 |
| o3c-active-s10 | 50000 | 6.54 to 6.63 | 6.79 to 7.08 | 7.21 to 7.96 | 6.71 to 7.04 (5) | 13 to 14 |
| o3c-revoked-s10 | 9378 | 317.54 to 319.83 | 326.71 to 341.67 | 343.13 to 711.63 | 319.79 to 325.50 (5) | 40 to 41 |
| o3c-unknown-s10 | 50000 | 6.54 to 6.58 | 6.83 to 6.92 | 7.33 to 7.75 | 6.75 to 6.92 (5) | 13 to 14 |
| o3c-active-s10000 | 50000 | 6.54 to 6.63 | 6.88 to 6.92 | 7.42 to 7.67 | 6.75 to 7.17 (64) | 13 to 14 |
| o3c-revoked-s10000 | 9305 | 319.50 to 322.08 | 327.50 to 331.79 | 344.79 to 354.42 | 320.75 to 323.50 (64) | 40 to 41 |
| o3c-unknown-s10000 | 50000 | 6.54 to 6.67 | 6.83 to 6.96 | 7.21 to 7.71 | 7.08 to 7.21 (64) | 13 |
| o3b | 9492 | 312.46 to 314.54 | 318.63 to 324.58 | 337.46 to 360.08 | 314.13 to 317.04 (64) | 38 to 39 |
| o4-decision | 8638 | 339.25 to 340.33 | 347.17 to 354.04 | 367.25 to 377.25 | 340.83 to 342.17 (64) | 41 |
| o4-decision-intent | 8359 | 355.33 to 355.92 | 365.58 to 369.67 | 384.25 to 393.38 | 357.71 to 360.33 (64) | 43 |
| o4-result | 8930 | 331.33 to 334.25 | 339.75 to 346.38 | 357.25 to 373.29 | 331.75 to 340.04 (64) | 40 |
| o4-result-decision | 8376 | 352.00 to 352.71 | 362.46 to 368.92 | 382.79 to 397.58 | 353.42 to 357.13 (64) | 42 to 43 |
| o4-stage-mismatch | 8498 | 350.33 to 351.96 | 360.46 to 364.17 | 377.63 to 387.96 | 350.75 to 353.83 (64) | 42 to 43 |
| o4-decision-ref-mismatch | 8867 | 335.04 to 336.17 | 344.92 to 348.13 | 362.33 to 372.58 | 336.38 to 339.42 (64) | 40 to 41 |
| o4-decision-badsig | 9430 | 316.63 to 319.00 | 326.04 to 332.17 | 342.42 to 355.29 | 319.25 to 321.75 (64) | 39 |
| o4-result-decision-16k | 7369 | 404.29 to 406.29 | 415.79 to 420.13 | 436.58 to 447.17 | 405.79 to 409.75 (64) | 42 to 43 |
| ceiling-o2-d256 | 200 | 83459.83 to 84037.92 | 83966.25 to 84557.04 | not reported | 83434.92 to 84557.04 (8) | 230 to 231 |

Batch points: distribution of batch mean latency per call over 1,000 consecutive calls, nanoseconds, not individual call latencies. The empty batch reference is the same loop around a call that does nothing, measured right after the point, never subtracted.

| Point | Batches per repetition | Batch mean median | p95 | p99 | Empty batch reference median | GC events per repetition |
|---|---|---|---|---|---|---|
| o3a-tracked-s10 | 2000 | 9.2 to 10.2 | 23.9 to 26.5 | 26.5 to 32.1 | 1.4 to 1.9 | 5 |
| o3a-untracked-s10 | 2000 | 14.4 to 29.8 | 17.0 to 35.1 | 30.3 to 45.2 | 1.3 | 3 |
| o3a-tracked-s10000 | 2000 | 13.3 to 14.2 | 14.4 to 14.8 | 15.4 to 16.4 | 2.2 | 3 |
| o3a-untracked-s10000 | 2000 | 28.6 to 34.2 | 29.9 to 35.0 | 32.8 to 38.7 | 1.3 | 2 to 3 |

## TypeScript, agent-passport-system 9.0.5 (npm), from UTF-8 JSON bytes, decoding and parsing included

Per call, microseconds. Ranges are over the repetitions. p99 only where a repetition has at least 1,000 samples. First use is one observation per measured instance.

| Point | Samples per repetition | Median | p95 | p99 | First use median (n) | GC events per repetition |
|---|---|---|---|---|---|---|
| o1b-intent | 9208 | 307.58 to 311.63 | 319.38 to 325.75 | 422.50 to 434.42 | 310.96 to 319.63 (64) | 143 to 144 |
| o1b-decision | 9262 | 319.96 to 323.00 | 333.42 to 338.38 | 409.71 to 418.38 | 322.75 to 324.88 (64) | 98 to 100 |
| o1b-result | 9425 | 316.04 to 318.96 | 324.54 to 332.08 | 347.25 to 360.88 | 317.04 to 320.75 (64) | 76 to 77 |
| o2-d1-valid | 8989 | 331.42 to 333.13 | 342.42 to 346.13 | 392.54 to 409.08 | 332.29 to 335.29 (64) | 84 to 85 |
| o2-d2-valid | 4533 | 658.33 to 664.63 | 680.17 to 694.38 | 787.33 to 822.54 | 660.08 to 664.38 (64) | 83 to 84 |
| o2-d4-valid | 2274 | 1313.42 to 1321.17 | 1349.38 to 1384.25 | 1454.92 to 1488.42 | 1314.63 to 1323.75 (64) | 83 |
| o2-d8-valid | 1145 | 2620.42 to 2641.96 | 2668.21 to 2758.04 | 2866.29 to 2982.38 | 2616.42 to 2649.38 (64) | 42 |
| o2-d16-valid | 1000 | 5243.67 to 5289.42 | 5463.08 to 5529.79 | 5523.79 to 5607.92 | 5233.92 to 5298.38 (64) | 73 |
| o2-d4-g10-valid | 2224 | 1350.38 to 1357.75 | 1380.92 to 1401.46 | 1573.25 to 1608.00 | 1346.17 to 1356.25 (64) | 43 |
| o2-d4-revoked | 1821 | 1635.42 to 1654.04 | 1668.88 to 1728.58 | 1870.33 to 1918.83 | 1628.29 to 1649.00 (64) | 40 to 41 |
| o2-d4-badsig | 2382 | 1249.67 to 1260.63 | 1277.71 to 1312.63 | 1463.42 to 1509.50 | 1253.13 to 1259.83 (64) | 39 |
| o2-d16-g10-valid | 1000 | 5379.71 to 5420.00 | 5611.50 to 5663.17 | 5656.46 to 6024.83 | 5355.33 to 5448.38 (16) | 76 to 77 |
| o3c-active-s10 | 50000 | 8.46 to 8.46 | 8.79 to 8.83 | 9.46 to 9.96 | 8.63 to 9.00 (5) | 15 to 16 |
| o3c-revoked-s10 | 9234 | 321.92 to 325.04 | 331.75 to 338.88 | 349.50 to 363.04 | 324.38 to 330.13 (5) | 40 to 41 |
| o3c-unknown-s10 | 50000 | 8.46 to 8.50 | 8.79 to 8.88 | 9.63 to 10.00 | 8.67 to 9.63 (5) | 15 to 16 |
| o3c-active-s10000 | 50000 | 8.46 to 8.58 | 8.75 to 8.92 | 9.46 to 10.04 | 8.63 to 8.88 (64) | 15 to 16 |
| o3c-revoked-s10000 | 9176 | 324.00 to 327.54 | 333.29 to 340.83 | 349.50 to 363.08 | 326.96 to 330.92 (64) | 40 to 41 |
| o3c-unknown-s10000 | 50000 | 8.46 to 8.54 | 8.83 to 8.92 | 9.88 to 10.04 | 8.92 to 9.08 (64) | 15 to 16 |
| o3b | 9407 | 316.88 to 318.21 | 322.63 to 329.21 | 342.71 to 351.63 | 318.25 to 321.71 (64) | 39 |
| o4-decision | 8702 | 343.63 to 345.75 | 351.96 to 360.17 | 373.54 to 385.67 | 346.13 to 347.96 (64) | 41 to 42 |
| o4-decision-intent | 8293 | 360.13 to 363.38 | 370.58 to 379.00 | 390.54 to 410.58 | 361.50 to 364.42 (64) | 43 to 44 |
| o4-result | 8831 | 335.71 to 338.54 | 343.29 to 351.54 | 362.79 to 376.63 | 336.58 to 339.54 (64) | 40 to 41 |
| o4-result-decision | 8351 | 357.83 to 359.54 | 367.13 to 371.75 | 387.83 to 397.67 | 359.08 to 363.58 (64) | 43 |
| o4-stage-mismatch | 8275 | 355.71 to 359.63 | 365.00 to 380.92 | 386.33 to 430.13 | 356.63 to 361.79 (64) | 42 to 43 |
| o4-decision-ref-mismatch | 8788 | 338.50 to 342.00 | 348.00 to 354.17 | 366.50 to 377.83 | 340.13 to 343.83 (64) | 41 |
| o4-decision-badsig | 9311 | 319.88 to 322.63 | 327.83 to 333.71 | 337.54 to 357.04 | 322.08 to 325.42 (64) | 39 |
| o4-result-decision-16k | 7169 | 414.54 to 418.54 | 426.79 to 446.38 | 446.38 to 493.96 | 416.00 to 430.58 (64) | 45 |
| ceiling-o2-d256 | 200 | 84433.92 to 85320.71 | 85004.75 to 85952.13 | not reported | 83948.88 to 85376.75 (8) | 233 |

Not applicable from JSON bytes: o1a, o3a-tracked-s10, o3a-untracked-s10, o3a-tracked-s10000, o3a-untracked-s10000.

## Python, agent-passport-system 5.0.1 (PyPI), prepared objects

Per call, microseconds. Ranges are over the repetitions. p99 only where a repetition has at least 1,000 samples. First use is one observation per measured instance.

| Point | Samples per repetition | Median | p95 | p99 | First use median (n) | GC events per repetition |
|---|---|---|---|---|---|---|
| o1a | 6199 | 479.33 to 483.96 | 486.04 to 497.29 | 491.08 to 514.46 | 479.67 to 483.71 (64) | 0 |
| o1b-intent | 3505 | 827.58 to 856.92 | 856.50 to 877.92 | 884.63 to 897.13 | 827.79 to 854.21 (64) | 31 |
| o1b-decision | 2924 | 1005.08 to 1027.92 | 1025.79 to 1049.00 | 1033.38 to 1085.33 | 1005.17 to 1026.79 (64) | 25 |
| o1b-result | 3078 | 941.54 to 970.88 | 953.75 to 1003.17 | 962.58 to 1032.38 | 942.63 to 969.88 (64) | 27 |
| o2-d1-valid | 3640 | 797.46 to 824.17 | 811.17 to 842.33 | 817.21 to 857.46 | 796.75 to 823.42 (64) | 5 |
| o2-d2-valid | 1828 | 1594.33 to 1649.50 | 1642.83 to 1683.92 | 1649.25 to 1737.71 | 1619.96 to 1654.67 (64) | 2 |
| o2-d4-valid | 1000 | 3188.17 to 3301.67 | 3228.00 to 3356.29 | 3244.00 to 3412.17 | 3200.58 to 3312.54 (64) | 1 |
| o2-d8-valid | 1000 | 6384.46 to 6568.71 | 6559.63 to 6618.75 | 6588.83 to 6699.08 | 6360.38 to 6574.42 (64) | 1 |
| o2-d16-valid | 1000 | 12768.50 to 13148.04 | 13043.63 to 13252.04 | 13147.83 to 13391.42 | 12781.21 to 13161.13 (64) | 1 |
| o2-d4-g10-valid | 1000 | 3425.00 to 3523.88 | 3494.04 to 3567.96 | 3518.04 to 3630.92 | 3434.25 to 3533.17 (64) | 1 |
| o2-d4-revoked | 1000 | 3935.71 to 4052.29 | 3957.96 to 4096.75 | 3973.21 to 4121.08 | 3946.21 to 4063.42 (64) | 4 |
| o2-d4-badsig | 1000 | 2865.17 to 2976.13 | 2960.75 to 3036.17 | 2982.29 to 3100.25 | 2867.04 to 2980.08 (64) | 2 |
| o2-d16-g10-valid | 1000 | 13681.21 to 14082.17 | 13973.54 to 14288.96 | 14099.79 to 14547.83 | 13704.17 to 14165.75 (16) | 1 |
| o3c-active-s10 | 50000 | 59.88 to 60.83 | 60.54 to 61.75 | 63.38 to 68.71 | 61.08 to 61.75 (5) | 0 |
| o3c-revoked-s10 | 3720 | 774.67 to 801.25 | 804.54 to 821.54 | 810.25 to 835.63 | 778.92 to 809.00 (5) | 0 |
| o3c-unknown-s10 | 48583 | 59.96 to 60.92 | 60.29 to 63.13 | 63.04 to 68.92 | 60.58 to 63.00 (5) | 0 |
| o3c-active-s10000 | 48225 | 60.38 to 61.75 | 61.13 to 65.83 | 67.58 to 74.46 | 60.67 to 63.67 (64) | 0 |
| o3c-revoked-s10000 | 3701 | 779.25 to 812.79 | 813.92 to 883.58 | 834.92 to 1305.38 | 779.25 to 810.25 (64) | 0 |
| o3c-unknown-s10000 | 49452 | 59.46 to 61.42 | 60.33 to 65.83 | 66.71 to 84.25 | 59.92 to 62.21 (64) | 0 |
| o3b | 4051 | 713.17 to 742.88 | 747.83 to 784.00 | 768.33 to 924.25 | 738.71 to 747.42 (64) | 5 |
| o4-decision | 2323 | 1262.63 to 1291.29 | 1303.88 to 1359.42 | 1319.83 to 1730.04 | 1263.54 to 1294.17 (64) | 27 |
| o4-decision-intent | 2058 | 1436.42 to 1482.33 | 1478.46 to 1573.71 | 1500.17 to 1905.42 | 1443.71 to 1490.58 (64) | 24 |
| o4-result | 2517 | 1159.88 to 1185.50 | 1199.63 to 1226.29 | 1220.75 to 1312.92 | 1162.67 to 1192.54 (64) | 29 |
| o4-result-decision | 2106 | 1403.96 to 1429.71 | 1445.92 to 1467.88 | 1464.08 to 1527.79 | 1411.13 to 1463.29 (64) | 24 |
| o4-stage-mismatch | 2100 | 1403.42 to 1423.63 | 1425.67 to 1454.50 | 1444.79 to 1503.58 | 1404.04 to 1425.13 (64) | 24 |
| o4-decision-ref-mismatch | 2417 | 1215.13 to 1241.96 | 1254.75 to 1281.04 | 1277.33 to 1405.92 | 1215.04 to 1240.21 (64) | 28 |
| o4-decision-badsig | 2896 | 1003.21 to 1032.25 | 1038.00 to 1087.13 | 1060.29 to 1253.46 | 1010.83 to 1037.58 (64) | 33 |
| o4-result-decision-16k | 1329 | 2230.92 to 2385.04 | 2281.13 to 4204.83 | 2302.33 to 8365.42 | 2236.96 to 2827.92 (64) | 15 |
| ceiling-o2-d256 | 200 | 207289.13 to 210564.63 | 209687.29 to 223463.67 | not reported | 206421.96 to 210388.13 (8) | 600 |

Batch points: distribution of batch mean latency per call over 1,000 consecutive calls, nanoseconds, not individual call latencies. The empty batch reference is the same loop around a call that does nothing, measured right after the point, never subtracted.

| Point | Batches per repetition | Batch mean median | p95 | p99 | Empty batch reference median | GC events per repetition |
|---|---|---|---|---|---|---|
| o3a-tracked-s10 | 2000 | 214.9 to 225.0 | 224.1 to 235.0 | 230.1 to 249.0 | 109.8 to 117.6 | 2848 |
| o3a-untracked-s10 | 2000 | 218.9 to 221.5 | 227.7 to 231.9 | 231.9 to 244.0 | 110.3 to 118.5 | 2846 |
| o3a-tracked-s10000 | 2000 | 217.3 to 224.3 | 227.7 to 233.7 | 231.4 to 243.7 | 110.1 to 116.1 | 2846 |
| o3a-untracked-s10000 | 2000 | 215.4 to 224.8 | 223.8 to 234.2 | 227.6 to 243.5 | 109.3 to 117.2 | 2846 |

## Python, agent-passport-system 5.0.1 (PyPI), from UTF-8 JSON bytes, decoding and parsing included

Per call, microseconds. Ranges are over the repetitions. p99 only where a repetition has at least 1,000 samples. First use is one observation per measured instance.

| Point | Samples per repetition | Median | p95 | p99 | First use median (n) | GC events per repetition |
|---|---|---|---|---|---|---|
| o1b-intent | 3443 | 861.75 to 869.79 | 880.33 to 949.17 | 893.75 to 1206.75 | 862.42 to 864.71 (64) | 30 |
| o1b-decision | 2894 | 1034.38 to 1046.46 | 1055.79 to 1111.75 | 1073.21 to 1291.79 | 1030.00 to 1043.67 (64) | 25 |
| o1b-result | 3057 | 974.83 to 980.96 | 994.75 to 1022.63 | 1010.75 to 1060.75 | 973.88 to 990.71 (64) | 27 |
| o2-d1-valid | 3597 | 825.67 to 833.38 | 844.08 to 858.29 | 859.13 to 890.79 | 827.00 to 837.21 (64) | 5 |
| o2-d2-valid | 1803 | 1646.08 to 1659.96 | 1671.38 to 1708.42 | 1688.58 to 1747.88 | 1645.00 to 1658.50 (64) | 2 |
| o2-d4-valid | 1000 | 3285.50 to 3322.46 | 3320.17 to 3409.71 | 3333.92 to 3535.25 | 3288.54 to 3344.67 (64) | 1 |
| o2-d8-valid | 1000 | 6577.79 to 6629.00 | 6626.38 to 6766.29 | 6666.04 to 6918.13 | 6569.88 to 6610.83 (64) | 1 |
| o2-d16-valid | 1000 | 13150.33 to 13225.13 | 13253.67 to 13456.75 | 13295.25 to 13696.04 | 13141.00 to 13224.63 (64) | 2 |
| o2-d4-g10-valid | 1000 | 3529.63 to 3552.75 | 3565.92 to 3657.13 | 3587.88 to 3897.17 | 3526.00 to 3558.00 (64) | 1 |
| o2-d4-revoked | 1000 | 4062.58 to 4077.17 | 4105.17 to 4144.04 | 4143.71 to 4237.92 | 4068.38 to 4085.63 (64) | 4 |
| o2-d4-badsig | 1008 | 2972.79 to 2977.29 | 3005.58 to 3043.25 | 3024.42 to 3118.17 | 2969.63 to 2979.92 (64) | 2 |
| o2-d16-g10-valid | 1000 | 14051.71 to 14124.88 | 14156.96 to 14259.50 | 14224.83 to 14561.00 | 14048.04 to 14179.75 (16) | 2 |
| o3c-active-s10 | 46633 | 64.25 to 64.96 | 65.83 to 66.71 | 70.63 to 73.13 | 64.83 to 65.92 (5) | 0 |
| o3c-revoked-s10 | 3703 | 805.71 to 811.21 | 821.46 to 832.75 | 837.25 to 859.25 | 808.17 to 816.75 (5) | 0 |
| o3c-unknown-s10 | 46784 | 64.17 to 65.00 | 64.83 to 67.71 | 70.83 to 73.75 | 64.54 to 65.88 (5) | 0 |
| o3c-active-s10000 | 46393 | 63.50 to 65.00 | 64.79 to 66.50 | 70.46 to 73.88 | 64.33 to 65.29 (64) | 0 |
| o3c-revoked-s10000 | 3695 | 808.75 to 816.38 | 825.63 to 846.00 | 842.08 to 879.50 | 810.08 to 813.67 (64) | 0 |
| o3c-unknown-s10000 | 46303 | 63.83 to 65.17 | 65.21 to 67.96 | 71.67 to 73.42 | 63.88 to 65.08 (64) | 0 |
| o3b | 4030 | 743.46 to 748.25 | 760.63 to 766.00 | 775.21 to 793.00 | 742.88 to 751.33 (64) | 5 |
| o4-decision | 2127 | 1290.21 to 1299.63 | 1312.96 to 1335.33 | 1329.92 to 1385.58 | 1290.71 to 1306.25 (64) | 25 |
| o4-decision-intent | 2008 | 1461.54 to 1479.38 | 1485.75 to 1533.38 | 1501.33 to 1599.04 | 1458.42 to 1475.38 (64) | 23 |
| o4-result | 2499 | 1186.88 to 1197.13 | 1208.83 to 1234.92 | 1223.96 to 1275.42 | 1188.13 to 1195.17 (64) | 29 |
| o4-result-decision | 2073 | 1429.29 to 1442.00 | 1455.04 to 1501.46 | 1472.71 to 1683.67 | 1433.00 to 1461.54 (64) | 24 |
| o4-stage-mismatch | 2068 | 1429.58 to 1441.21 | 1457.71 to 1488.13 | 1476.21 to 1552.96 | 1430.50 to 1448.13 (64) | 24 |
| o4-decision-ref-mismatch | 2306 | 1245.13 to 1255.33 | 1271.92 to 1301.75 | 1289.58 to 1336.92 | 1252.75 to 1263.25 (64) | 27 |
| o4-decision-badsig | 2791 | 1031.25 to 1038.04 | 1053.00 to 1069.50 | 1069.58 to 1114.58 | 1030.50 to 1042.88 (64) | 33 |
| o4-result-decision-16k | 1315 | 2270.71 to 2290.38 | 2299.92 to 2369.08 | 2318.67 to 2457.08 | 2270.38 to 2288.79 (64) | 15 |
| ceiling-o2-d256 | 200 | 210934.54 to 212180.25 | 212939.13 to 214961.04 | not reported | 210568.46 to 211854.13 (8) | 1000 |

Not applicable from JSON bytes: o1a, o3a-tracked-s10, o3a-untracked-s10, o3a-tracked-s10000, o3a-untracked-s10000.

## Drift across repetitions

122 point rows. Monotonic rising: 1. Monotonic falling: 0. Expected by chance in each direction: about 1.0.
Last repetition median over first, across rows: lowest 0.594, median 1, highest 1.029.

| Row | Medians in order, ns | Spearman |
|---|---|---|
| ts/parse/o4-decision-badsig | 319875, 320709, 321542, 322542, 322625 | 1 |

## Machine state

Thermal or performance warnings recorded during the round: none. Samples in machine.log: 163. Power source lines not on AC: 211.
One minute load average at timing process starts and ends: 2.04 to 3.85.

