# N1 night test report

Episodes counted: 18 of 18

| measure | U (unedited 1.7B) | L (S-a1) | C (3B v29) |
|---|---|---|---|
| deaths | 5.167 | 5.833 | 6.167 |
| aliveAtEnd | 0.000 | 0.000 | 0.000 |
| healthLost | 109.900 | 118.367 | 128.883 |
| foodAtEnd | 14.667 | 17.500 | 12.167 |
| nightShelteredShare | 0.051 | 0.013 | 0.016 |
| survivalModelActed | 0.407 | 0.312 | 0.215 |
| floorShare | 0.452 | 0.494 | 0.526 |
| handShare | 0.141 | 0.193 | 0.259 |
| survivalSaidNothing | 0.042 | 0.015 | 0.011 |

L - U deaths per night: 0.667 (95% 0.167 to 1.333), pairs 6
L - C deaths per night: -0.333 (95% -1.500 to 0.833), pairs 6

Pre-declared verdict: **NOT PASSED**

Rule (declared before any episode): L - U < 0 with the 95% CI excluding 0, and L not shown worse than C (the 95% CI of L - C reaches 0 or below). No live promotion from this result without the user's OK.
