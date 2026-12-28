# How the reader was trained

The box at the top of Afterword is read by two small neural networks that run in the visitor's browser and vote. Together, `site/reader-a.bin` and `site/reader-b.bin` are about 500 KB. Nothing typed there is sent anywhere.

## What it does
It marks each word as part of a bank, insurer, phone company, provident fund, tax or Aadhaar mention, or none. For each bank and insurer it also says whether the text names a nominee. `site/js/listen.js` then finds the proper name in a list of every Indian bank, and `site/js/reader.js` runs the networks in plain JavaScript.

## Data
| Source | Licence | Used for |
| --- | --- | --- |
| [Razorpay IFSC](https://github.com/razorpay/ifsc) bank registry | MIT | Names of about 1,430 banks (also `site/banks.json`) |
| [Life insurance death claims, India](https://www.kaggle.com/datasets/bhanageviraj/life-insurance-death-claims-dataindia-2018-2022) (Kaggle) | Apache 2.0 | Insurers families claim from |
| [Indian names](https://www.kaggle.com/datasets/meemr5/indian-names-boys-girls) (Kaggle) | CC0 | People's names |
| [Hinglish TOP](https://www.kaggle.com/datasets/nexuswho/hinglish-top-dataset) (Kaggle), human part | Apache 2.0 | Real Hindi-English sentences about other things |
| [COMI-LINGUA](https://huggingface.co/datasets/LingoIITGN/COMI-LINGUA) | CC BY 4.0 | The same |
| [MASSIVE](https://huggingface.co/datasets/mteb/amazon_massive_intent), English and Hindi | CC BY 4.0 | The same |

We know of no public collection of messages from bereaved families. `gen.py` writes the training sentences from patterns, the real names above, spelling mistakes and real unrelated sentences. The data itself is not in this repository.

## Results
Fixed patterns are what the site used before. "Fully right" means every organisation, its name and every nominee remark, with nothing extra.

| Test | Fixed patterns | Trained reader |
| --- | --- | --- |
| Exam 3, 30 messages, opened once after all choices were made | 40% fully right | **83% fully right** |
| Exams 1, 2 and practice, 140 messages, used while improving it | 29% | 96% |
| Mentions of 200 banks kept out of training, in generated text | not measured | 97% found |
| 3,000 real sentences about other things | not measured | 0.4% false alarms |

Exam 3 is the fair number. After it we added two fixed rules, tested only on sentences already seen: no nominee is inferred from a text that mentions none, and plain items on a list ("bank account, phone") are filled in if the networks leave them out.

## Limits
- We wrote both the exams and the training patterns, so real families will phrase things the exams do not cover. The page always shows what it understood, and every line can be corrected.
- English, Hindi and Hindi in English letters only.

## Run it
The published `reader-a` was trained on an earlier version of the generated text, so a new run will differ a little. `gen.py` expects the datasets in `data/`, then:
```shell
python gen.py
python train.py a 8192 24 64 7 2
python train.py b 8192 24 64 7 5
node score.mjs exam-3.txt ./model.mjs -v
```
