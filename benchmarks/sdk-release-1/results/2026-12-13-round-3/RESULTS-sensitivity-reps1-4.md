# Round results: out/round-3-sensitivity-reps1-4

Host: Apple M3, Darwin arm64 (redacted-host). Runner commit d9988ebc87f286b5e8e024002e364939c13e4b12. 4 repetitions. Eligible: true.

Started 2026-12-13T02:00:35Z, 16 timing processes, first 2026-12-13T02:12:20Z, last ended 2026-12-13T03:07:57Z.

TypeScript, agent-passport-system 9.0.5 (npm): clock read pair median 41.0 ns, timer step 41.0 ns, empty operation median 41.0 ns.
Python, agent-passport-system 5.0.1 (PyPI): clock read pair median 41.0 to 42.0 ns, timer step 41.0 ns, empty operation median 83.0 ns.

## TypeScript, agent-passport-system 9.0.5 (npm), prepared objects

Per call, microseconds. Ranges are over the repetitions. p99 only where a repetition has at least 1,000 samples. First use is one observation per measured instance.

| Point | Samples per repetition | Median | p95 | p99 | First use median (n) | GC events per repetition |
|---|---|---|---|---|---|---|
| o1a | 43716 | 67.29 to 67.88 | 69.42 to 70.46 | 74.29 to 76.71 | 68.92 to 69.08 (64) | 0 |
| o1b-intent | 9153 | 303.88 to 305.25 | 315.83 to 321.71 | 394.96 to 414.04 | 305.79 to 307.29 (64) | 140 |
| o1b-decision | 9365 | 317.25 to 318.71 | 329.88 to 331.67 | 405.38 to 407.04 | 317.54 to 320.75 (64) | 124 to 130 |
| o1b-result | 9512 | 312.33 to 313.04 | 319.83 to 324.13 | 344.17 to 349.92 | 313.67 to 316.33 (64) | 76 to 77 |
| o2-d1-valid | 9106 | 327.04 to 329.21 | 338.75 to 339.75 | 384.67 to 387.67 | 329.08 to 331.63 (64) | 85 |
| o2-d2-valid | 4568 | 651.25 to 655.42 | 672.46 to 676.21 | 775.08 to 779.21 | 652.96 to 656.88 (64) | 83 to 84 |
| o2-d4-valid | 2293 | 1298.96 to 1307.50 | 1334.96 to 1352.92 | 1434.46 to 1447.71 | 1306.92 to 1328.25 (64) | 83 |
| o2-d8-valid | 1152 | 2596.50 to 2605.04 | 2709.92 to 2726.50 | 2742.46 to 2772.25 | 2609.38 to 2620.96 (64) | 83 |
| o2-d16-valid | 1000 | 5206.75 to 5210.96 | 5416.58 to 5439.17 | 5473.00 to 5564.17 | 5182.04 to 5236.08 (64) | 72 |
| o2-d4-g10-valid | 2239 | 1333.29 to 1339.92 | 1364.08 to 1376.79 | 1564.21 to 1580.83 | 1336.75 to 1344.96 (64) | 42 |
| o2-d4-revoked | 1839 | 1621.79 to 1630.21 | 1660.79 to 1682.63 | 1866.58 to 1881.63 | 1620.46 to 1631.96 (64) | 41 |
| o2-d4-badsig | 2402 | 1238.04 to 1243.42 | 1268.29 to 1273.92 | 1455.08 to 1461.00 | 1240.00 to 1251.96 (64) | 39 |
| o2-d16-g10-valid | 1000 | 5320.42 to 5351.88 | 5524.00 to 5559.71 | 5574.33 to 5616.67 | 5334.92 to 5383.46 (16) | 75 |
| o3c-active-s10 | 50000 | 6.54 to 6.63 | 6.79 to 7.08 | 7.21 to 7.96 | 6.79 to 7.04 (5) | 13 to 14 |
| o3c-revoked-s10 | 9378 | 317.54 to 318.75 | 326.71 to 328.96 | 343.13 to 345.42 | 319.79 to 325.50 (5) | 40 to 41 |
| o3c-unknown-s10 | 50000 | 6.54 to 6.58 | 6.83 to 6.92 | 7.33 to 7.75 | 6.75 to 6.92 (5) | 13 to 14 |
| o3c-active-s10000 | 50000 | 6.54 to 6.63 | 6.88 to 6.92 | 7.42 to 7.67 | 6.96 to 7.17 (64) | 13 to 14 |
| o3c-revoked-s10000 | 9305 | 319.50 to 322.08 | 327.50 to 329.46 | 344.79 to 347.96 | 322.17 to 323.50 (64) | 40 to 41 |
| o3c-unknown-s10000 | 50000 | 6.54 to 6.67 | 6.83 to 6.96 | 7.21 to 7.67 | 7.08 to 7.21 (64) | 13 |
| o3b | 9492 | 312.46 to 314.54 | 318.63 to 324.58 | 337.46 to 360.08 | 314.13 to 317.04 (64) | 38 to 39 |
| o4-decision | 8638 | 339.25 to 340.21 | 347.17 to 351.46 | 367.25 to 375.04 | 340.83 to 342.17 (64) | 41 |
| o4-decision-intent | 8359 | 355.33 to 355.79 | 365.58 to 368.58 | 384.25 to 389.04 | 357.71 to 360.33 (64) | 43 |
| o4-result | 8930 | 331.33 to 334.25 | 339.75 to 346.38 | 357.25 to 373.29 | 334.04 to 340.04 (64) | 40 |
| o4-result-decision | 8376 | 352.17 to 352.71 | 362.46 to 368.92 | 382.79 to 397.58 | 353.42 to 357.13 (64) | 42 |
| o4-stage-mismatch | 8498 | 350.33 to 351.96 | 360.46 to 364.17 | 377.63 to 386.38 | 350.75 to 353.83 (64) | 42 to 43 |
| o4-decision-ref-mismatch | 8867 | 335.04 to 336.17 | 344.92 to 347.29 | 362.33 to 364.50 | 336.38 to 339.42 (64) | 40 to 41 |
| o4-decision-badsig | 9430 | 316.63 to 318.54 | 326.04 to 329.33 | 342.42 to 349.04 | 319.25 to 321.75 (64) | 39 |
| o4-result-decision-16k | 7369 | 404.29 to 406.29 | 415.79 to 420.13 | 436.58 to 442.88 | 405.79 to 409.75 (64) | 42 to 43 |
| ceiling-o2-d256 | 200 | 83459.83 to 83951.42 | 83966.25 to 84557.04 | not reported | 83434.92 to 84557.04 (8) | 230 to 231 |

Batch points: distribution of batch mean latency per call over 1,000 consecutive calls, nanoseconds, not individual call latencies. The empty batch reference is the same loop around a call that does nothing, measured right after the point, never subtracted.

| Point | Batches per repetition | Batch mean median | p95 | p99 | Empty batch reference median | GC events per repetition |
|---|---|---|---|---|---|---|
| o3a-tracked-s10 | 2000 | 9.2 to 10.2 | 23.9 to 26.5 | 26.5 to 32.1 | 1.4 to 1.9 | 5 |
| o3a-untracked-s10 | 2000 | 14.4 to 29.8 | 17.0 to 35.1 | 30.3 to 45.2 | 1.3 | 3 |
| o3a-tracked-s10000 | 2000 | 13.8 to 14.2 | 14.4 to 14.8 | 15.4 to 16.4 | 2.2 | 3 |
| o3a-untracked-s10000 | 2000 | 28.6 to 34.2 | 29.9 to 35.0 | 32.8 to 38.7 | 1.3 | 2 to 3 |

## TypeScript, agent-passport-system 9.0.5 (npm), from UTF-8 JSON bytes, decoding and parsing included

Per call, microseconds. Ranges are over the repetitions. p99 only where a repetition has at least 1,000 samples. First use is one observation per measured instance.

| Point | Samples per repetition | Median | p95 | p99 | First use median (n) | GC events per repetition |
|---|---|---|---|---|---|---|
| o1b-intent | 9208 | 307.58 to 311.63 | 319.38 to 325.75 | 422.50 to 425.04 | 310.96 to 319.63 (64) | 143 to 144 |
| o1b-decision | 9262 | 319.96 to 322.75 | 333.42 to 336.21 | 409.71 to 412.13 | 322.75 to 324.71 (64) | 98 to 100 |
| o1b-result | 9425 | 316.04 to 317.54 | 324.54 to 327.67 | 347.25 to 360.38 | 317.04 to 320.58 (64) | 76 to 77 |
| o2-d1-valid | 8989 | 331.42 to 332.88 | 342.42 to 345.83 | 392.54 to 409.08 | 332.29 to 335.13 (64) | 84 to 85 |
| o2-d2-valid | 4533 | 658.33 to 664.63 | 680.17 to 694.38 | 787.33 to 822.54 | 660.08 to 663.42 (64) | 83 to 84 |
| o2-d4-valid | 2274 | 1313.42 to 1321.17 | 1349.38 to 1363.17 | 1454.92 to 1463.00 | 1314.63 to 1322.67 (64) | 83 |
| o2-d8-valid | 1145 | 2620.42 to 2635.92 | 2668.21 to 2758.04 | 2866.29 to 2982.38 | 2616.42 to 2625.17 (64) | 42 |
| o2-d16-valid | 1000 | 5243.67 to 5289.42 | 5463.08 to 5503.29 | 5523.79 to 5570.04 | 5233.92 to 5298.38 (64) | 73 |
| o2-d4-g10-valid | 2224 | 1350.38 to 1357.75 | 1380.92 to 1387.88 | 1573.25 to 1584.58 | 1346.17 to 1356.25 (64) | 43 |
| o2-d4-revoked | 1821 | 1635.42 to 1644.92 | 1668.88 to 1677.75 | 1870.33 to 1887.08 | 1628.29 to 1641.58 (64) | 40 to 41 |
| o2-d4-badsig | 2382 | 1249.67 to 1256.96 | 1277.71 to 1291.58 | 1463.42 to 1483.17 | 1253.13 to 1259.83 (64) | 39 |
| o2-d16-g10-valid | 1000 | 5379.71 to 5409.63 | 5611.50 to 5638.25 | 5656.46 to 6024.83 | 5355.33 to 5422.92 (16) | 76 to 77 |
| o3c-active-s10 | 50000 | 8.46 to 8.46 | 8.79 to 8.83 | 9.46 to 9.88 | 8.63 to 9.00 (5) | 15 to 16 |
| o3c-revoked-s10 | 9234 | 321.92 to 325.04 | 331.75 to 334.46 | 349.50 to 356.92 | 324.38 to 330.13 (5) | 40 to 41 |
| o3c-unknown-s10 | 50000 | 8.46 to 8.50 | 8.79 to 8.88 | 9.63 to 10.00 | 8.83 to 9.63 (5) | 15 to 16 |
| o3c-active-s10000 | 50000 | 8.46 to 8.58 | 8.75 to 8.92 | 9.46 to 9.92 | 8.63 to 8.88 (64) | 15 to 16 |
| o3c-revoked-s10000 | 9176 | 324.00 to 327.54 | 333.29 to 340.83 | 349.50 to 363.08 | 327.92 to 330.92 (64) | 40 to 41 |
| o3c-unknown-s10000 | 50000 | 8.46 to 8.54 | 8.83 to 8.92 | 9.88 to 10.04 | 8.92 to 9.08 (64) | 15 to 16 |
| o3b | 9407 | 316.88 to 317.88 | 322.63 to 327.54 | 342.71 to 344.96 | 318.25 to 320.71 (64) | 39 |
| o4-decision | 8702 | 343.63 to 345.75 | 351.96 to 360.17 | 373.54 to 385.67 | 346.13 to 347.96 (64) | 41 to 42 |
| o4-decision-intent | 8293 | 360.13 to 363.38 | 370.58 to 379.00 | 390.54 to 410.58 | 361.50 to 364.42 (64) | 43 to 44 |
| o4-result | 8831 | 335.71 to 338.54 | 343.29 to 350.46 | 362.79 to 372.63 | 336.58 to 339.38 (64) | 40 to 41 |
| o4-result-decision | 8351 | 357.83 to 359.54 | 367.13 to 370.92 | 387.83 to 391.79 | 359.08 to 363.58 (64) | 43 |
| o4-stage-mismatch | 8275 | 355.71 to 359.63 | 365.00 to 380.92 | 386.33 to 430.13 | 356.63 to 361.79 (64) | 43 |
| o4-decision-ref-mismatch | 8788 | 338.50 to 340.42 | 348.00 to 348.71 | 366.50 to 368.25 | 340.13 to 342.38 (64) | 41 |
| o4-decision-badsig | 9311 | 319.88 to 322.54 | 327.83 to 333.54 | 337.54 to 353.67 | 322.08 to 325.42 (64) | 39 |
| o4-result-decision-16k | 7169 | 414.54 to 417.58 | 426.79 to 428.96 | 446.38 to 459.79 | 416.00 to 417.13 (64) | 45 |
| ceiling-o2-d256 | 200 | 84433.92 to 84586.79 | 85004.75 to 85472.92 | not reported | 83948.88 to 84291.83 (8) | 233 |

Not applicable from JSON bytes: o1a, o3a-tracked-s10, o3a-untracked-s10, o3a-tracked-s10000, o3a-untracked-s10000.

## Python, agent-passport-system 5.0.1 (PyPI), prepared objects

Per call, microseconds. Ranges are over the repetitions. p99 only where a repetition has at least 1,000 samples. First use is one observation per measured instance.

| Point | Samples per repetition | Median | p95 | p99 | First use median (n) | GC events per repetition |
|---|---|---|---|---|---|---|
| o1a | 6199 | 479.33 to 483.96 | 486.04 to 497.04 | 491.08 to 512.13 | 479.67 to 483.67 (64) | 0 |
| o1b-intent | 3505 | 840.67 to 856.92 | 856.50 to 877.92 | 884.63 to 897.13 | 841.21 to 854.21 (64) | 31 |
| o1b-decision | 2924 | 1017.04 to 1027.92 | 1025.79 to 1049.00 | 1033.38 to 1063.96 | 1024.25 to 1026.79 (64) | 25 |
| o1b-result | 3078 | 946.13 to 970.88 | 953.75 to 1003.17 | 962.58 to 1032.38 | 945.88 to 969.88 (64) | 27 |
| o2-d1-valid | 3640 | 802.50 to 824.17 | 811.17 to 842.33 | 817.21 to 857.46 | 804.38 to 823.42 (64) | 5 |
| o2-d2-valid | 1828 | 1624.92 to 1649.50 | 1642.83 to 1683.92 | 1649.25 to 1737.71 | 1637.38 to 1654.67 (64) | 2 |
| o2-d4-valid | 1000 | 3210.04 to 3301.67 | 3228.00 to 3356.29 | 3244.00 to 3412.17 | 3217.00 to 3312.54 (64) | 1 |
| o2-d8-valid | 1000 | 6441.92 to 6568.71 | 6559.63 to 6618.75 | 6588.83 to 6699.08 | 6534.67 to 6574.42 (64) | 1 |
| o2-d16-valid | 1000 | 12835.33 to 13148.04 | 13043.63 to 13252.04 | 13147.83 to 13391.42 | 12822.29 to 13161.13 (64) | 1 |
| o2-d4-g10-valid | 1000 | 3443.54 to 3523.88 | 3494.04 to 3567.96 | 3518.04 to 3630.92 | 3446.71 to 3533.17 (64) | 1 |
| o2-d4-revoked | 1000 | 3935.71 to 4052.29 | 3957.96 to 4096.75 | 3973.21 to 4121.08 | 3946.21 to 4063.42 (64) | 4 |
| o2-d4-badsig | 1000 | 2926.25 to 2976.13 | 2967.08 to 3036.17 | 2982.29 to 3100.25 | 2882.17 to 2980.08 (64) | 2 |
| o2-d16-g10-valid | 1000 | 13792.79 to 14082.17 | 13973.54 to 14288.96 | 14137.42 to 14547.83 | 13895.54 to 14165.75 (16) | 1 |
| o3c-active-s10 | 50000 | 59.88 to 60.83 | 60.54 to 61.75 | 63.38 to 67.54 | 61.08 to 61.75 (5) | 0 |
| o3c-revoked-s10 | 3720 | 791.58 to 801.25 | 804.54 to 821.54 | 810.25 to 835.63 | 795.92 to 809.00 (5) | 0 |
| o3c-unknown-s10 | 48583 | 59.96 to 60.67 | 60.29 to 61.58 | 63.04 to 68.17 | 60.58 to 63.00 (5) | 0 |
| o3c-active-s10000 | 48225 | 60.38 to 61.75 | 61.13 to 65.83 | 67.58 to 74.46 | 60.67 to 63.67 (64) | 0 |
| o3c-revoked-s10000 | 3701 | 805.50 to 812.79 | 823.21 to 883.58 | 835.88 to 1305.38 | 804.71 to 810.25 (64) | 0 |
| o3c-unknown-s10000 | 49452 | 59.46 to 61.42 | 60.33 to 65.83 | 66.71 to 84.25 | 59.92 to 62.21 (64) | 0 |
| o3b | 4051 | 738.46 to 742.88 | 754.38 to 784.00 | 768.33 to 924.25 | 739.92 to 747.42 (64) | 5 |
| o4-decision | 2323 | 1283.33 to 1291.29 | 1306.38 to 1359.42 | 1319.83 to 1730.04 | 1283.00 to 1294.17 (64) | 27 |
| o4-decision-intent | 2058 | 1457.63 to 1482.33 | 1482.79 to 1573.71 | 1500.17 to 1905.42 | 1456.13 to 1490.58 (64) | 24 |
| o4-result | 2517 | 1182.96 to 1185.50 | 1206.67 to 1226.29 | 1220.75 to 1312.92 | 1185.67 to 1192.54 (64) | 29 |
| o4-result-decision | 2106 | 1420.71 to 1429.71 | 1446.63 to 1467.88 | 1464.08 to 1527.79 | 1418.96 to 1463.29 (64) | 24 |
| o4-stage-mismatch | 2100 | 1404.21 to 1423.63 | 1425.67 to 1451.42 | 1444.79 to 1480.71 | 1404.04 to 1425.13 (64) | 24 |
| o4-decision-ref-mismatch | 2417 | 1236.50 to 1241.96 | 1264.50 to 1281.04 | 1277.33 to 1405.92 | 1234.13 to 1240.21 (64) | 28 |
| o4-decision-badsig | 2896 | 1024.71 to 1032.25 | 1045.79 to 1087.13 | 1060.29 to 1253.46 | 1026.71 to 1037.58 (64) | 33 |
| o4-result-decision-16k | 1329 | 2255.04 to 2385.04 | 2285.50 to 4204.83 | 2302.33 to 8365.42 | 2253.33 to 2827.92 (64) | 15 |
| ceiling-o2-d256 | 200 | 209498.04 to 210564.63 | 211234.29 to 223463.67 | not reported | 209829.83 to 210388.13 (8) | 600 |

Batch points: distribution of batch mean latency per call over 1,000 consecutive calls, nanoseconds, not individual call latencies. The empty batch reference is the same loop around a call that does nothing, measured right after the point, never subtracted.

| Point | Batches per repetition | Batch mean median | p95 | p99 | Empty batch reference median | GC events per repetition |
|---|---|---|---|---|---|---|
| o3a-tracked-s10 | 2000 | 214.9 to 225.0 | 224.1 to 235.0 | 230.1 to 249.0 | 111.8 to 117.6 | 2848 |
| o3a-untracked-s10 | 2000 | 218.9 to 221.5 | 227.7 to 231.0 | 231.9 to 239.6 | 110.9 to 118.5 | 2846 |
| o3a-tracked-s10000 | 2000 | 217.3 to 224.3 | 227.7 to 233.7 | 231.4 to 243.0 | 110.8 to 116.1 | 2846 |
| o3a-untracked-s10000 | 2000 | 215.4 to 224.8 | 223.8 to 234.2 | 227.6 to 243.5 | 113.3 to 117.2 | 2846 |

## Python, agent-passport-system 5.0.1 (PyPI), from UTF-8 JSON bytes, decoding and parsing included

Per call, microseconds. Ranges are over the repetitions. p99 only where a repetition has at least 1,000 samples. First use is one observation per measured instance.

| Point | Samples per repetition | Median | p95 | p99 | First use median (n) | GC events per repetition |
|---|---|---|---|---|---|---|
| o1b-intent | 3443 | 861.75 to 865.79 | 880.33 to 949.17 | 893.75 to 1206.75 | 862.42 to 864.71 (64) | 30 |
| o1b-decision | 2894 | 1034.38 to 1046.46 | 1055.79 to 1111.75 | 1073.21 to 1291.79 | 1030.00 to 1043.67 (64) | 25 |
| o1b-result | 3057 | 974.83 to 980.96 | 994.75 to 1022.63 | 1010.75 to 1060.75 | 973.88 to 990.71 (64) | 27 |
| o2-d1-valid | 3597 | 825.67 to 833.38 | 844.08 to 858.29 | 859.13 to 884.46 | 827.00 to 837.21 (64) | 5 |
| o2-d2-valid | 1803 | 1646.08 to 1659.96 | 1671.38 to 1708.42 | 1688.58 to 1747.88 | 1645.00 to 1657.71 (64) | 2 |
| o2-d4-valid | 1000 | 3285.50 to 3313.17 | 3320.17 to 3380.00 | 3333.92 to 3425.21 | 3288.54 to 3313.75 (64) | 1 |
| o2-d8-valid | 1000 | 6577.79 to 6629.00 | 6626.38 to 6766.29 | 6666.04 to 6918.13 | 6569.88 to 6610.83 (64) | 1 |
| o2-d16-valid | 1000 | 13150.33 to 13225.13 | 13253.67 to 13456.75 | 13295.25 to 13696.04 | 13141.00 to 13217.54 (64) | 2 |
| o2-d4-g10-valid | 1000 | 3529.63 to 3552.75 | 3565.92 to 3657.13 | 3587.88 to 3897.17 | 3526.00 to 3545.04 (64) | 1 |
| o2-d4-revoked | 1000 | 4062.58 to 4072.46 | 4105.17 to 4144.04 | 4143.71 to 4237.92 | 4068.38 to 4085.63 (64) | 4 |
| o2-d4-badsig | 1008 | 2972.79 to 2977.29 | 3005.58 to 3043.25 | 3024.42 to 3118.17 | 2969.63 to 2979.92 (64) | 2 |
| o2-d16-g10-valid | 1000 | 14051.71 to 14111.38 | 14156.96 to 14248.46 | 14224.83 to 14561.00 | 14048.04 to 14140.00 (16) | 2 |
| o3c-active-s10 | 46633 | 64.25 to 64.96 | 65.83 to 66.29 | 70.63 to 73.04 | 64.83 to 65.92 (5) | 0 |
| o3c-revoked-s10 | 3703 | 805.71 to 811.21 | 821.46 to 832.75 | 837.25 to 859.25 | 808.17 to 811.67 (5) | 0 |
| o3c-unknown-s10 | 46784 | 64.17 to 65.00 | 64.83 to 67.71 | 70.83 to 73.75 | 64.54 to 65.88 (5) | 0 |
| o3c-active-s10000 | 46393 | 63.50 to 65.00 | 64.79 to 66.46 | 70.46 to 73.54 | 64.67 to 65.29 (64) | 0 |
| o3c-revoked-s10000 | 3695 | 808.75 to 816.38 | 825.63 to 846.00 | 842.08 to 879.50 | 810.08 to 813.67 (64) | 0 |
| o3c-unknown-s10000 | 46303 | 63.83 to 65.17 | 65.21 to 67.96 | 71.67 to 73.42 | 63.88 to 65.08 (64) | 0 |
| o3b | 4030 | 743.46 to 748.25 | 760.63 to 766.00 | 775.21 to 793.00 | 742.88 to 751.33 (64) | 5 |
| o4-decision | 2127 | 1290.21 to 1299.63 | 1312.96 to 1335.33 | 1329.92 to 1385.58 | 1290.71 to 1306.25 (64) | 25 |
| o4-decision-intent | 2008 | 1461.54 to 1479.38 | 1485.75 to 1533.38 | 1501.33 to 1599.04 | 1458.42 to 1475.38 (64) | 23 |
| o4-result | 2499 | 1186.88 to 1196.79 | 1208.83 to 1234.92 | 1223.96 to 1275.42 | 1188.13 to 1195.17 (64) | 29 |
| o4-result-decision | 2073 | 1429.29 to 1442.00 | 1455.04 to 1501.46 | 1472.71 to 1683.67 | 1433.00 to 1461.54 (64) | 24 |
| o4-stage-mismatch | 2068 | 1429.58 to 1441.21 | 1457.71 to 1488.13 | 1476.21 to 1552.96 | 1430.50 to 1448.13 (64) | 24 |
| o4-decision-ref-mismatch | 2306 | 1245.13 to 1255.33 | 1271.92 to 1301.75 | 1289.58 to 1336.92 | 1252.75 to 1263.25 (64) | 27 |
| o4-decision-badsig | 2791 | 1031.25 to 1038.04 | 1053.00 to 1069.50 | 1069.58 to 1114.58 | 1030.50 to 1042.88 (64) | 33 |
| o4-result-decision-16k | 1315 | 2270.71 to 2290.38 | 2299.92 to 2369.08 | 2318.67 to 2457.08 | 2270.38 to 2288.79 (64) | 15 |
| ceiling-o2-d256 | 200 | 210934.54 to 211687.46 | 212939.13 to 214252.46 | not reported | 210568.46 to 211418.21 (8) | 1000 |

Not applicable from JSON bytes: o1a, o3a-tracked-s10, o3a-untracked-s10, o3a-tracked-s10000, o3a-untracked-s10000.

## Drift across repetitions

122 point rows. Monotonic rising: 9. Monotonic falling: 0. Expected by chance in each direction: about 1.0.
Last repetition median over first, across rows: lowest 0.963, median 1.001, highest 1.185.

| Row | Medians in order, ns | Spearman |
|---|---|---|
| ts/parse/o1b-intent | 307583, 308333, 308458, 311625 | 1 |
| ts/parse/o2-d2-valid | 658334, 658792, 659542, 664625 | 1 |
| ts/parse/o3c-revoked-s10 | 321917, 322458, 322459, 325041 | 1 |
| ts/parse/o4-decision | 343625, 344041, 344542, 345750 | 1 |
| ts/parse/o4-decision-badsig | 319875, 320709, 321542, 322542 | 1 |
| py/warm/o3c-active-s10000 | 60375, 60416, 60459, 61750 | 1 |
| py/parse/o1b-decision | 1034375, 1034542, 1035458, 1046459 | 1 |
| py/parse/o1b-result | 974833, 975542, 977125, 980959 | 1 |
| py/parse/o2-d4-badsig | 2972791, 2973791, 2977125, 2977291 | 1 |

## Machine state

Thermal or performance warnings recorded during the round: none. Samples in machine.log: 163. Power source lines not on AC: 211.
One minute load average at timing process starts and ends: 2.04 to 3.15.

