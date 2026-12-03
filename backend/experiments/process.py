import json
import pandas as pd
# pyrefly: ignore [missing-import]
import matplotlib.pyplot as plt
# pyrefly: ignore [missing-import]
import matplotlib.image as mpimg

extracted = pd.read_json("extracted_bill.json")
blocks = extracted["blocks"].tolist()

contents = []

for block in blocks:
    for line in block["lines"]:
        for element in line["elements"]:
            contents.append({
                "top": element["frame"]["top"], 
                "left": element["frame"]["left"], 
                "text": element["text"],
                "height": element["frame"]["height"],
            })

contents.sort(key= lambda c: (c["top"], c["left"]))

# for i in range(0, len(contents) - 1):
#     for j in range(0, len(contents) - 1 - i):
#         if((contents[j]["top"] > contents[j + 1]["top"]) or (contents[j]["top"] == contents[j + 1]["top"] and contents[j]["left"] > contents[j + 1]["left"])):
#             contents[j], contents[j + 1] = contents[j + 1], contents[j]

# for content in contents:
#     print(content)

print(json.dumps(contents))

# tops = []
# lefts = []
# for content in contents:
#     tops.append(content["top"])
#     lefts.append(content["left"])

# img = mpimg.imread("bill (13).jpeg")
# plt.imshow(img)
# # plt.scatter(lefts, tops, c="red", s=10)
# # plt.show()

# print("image size (w,h):", img.shape[1], img.shape[0])
# print("max left:", max(lefts), "max top:", max(tops))

# w_scale = img.shape[1] / max(lefts)
# h_scale = img.shape[0] / max(tops)

# tops_scaled = [top * h_scale for top in tops]
# lefts_scaled = [left * w_scale for left in lefts]

# plt.scatter(lefts_scaled, tops_scaled, c="red", s=10)
# plt.show()

# def group_rows(words):
#     for w in words:
#         w["vertical_center"] = w["top"] + w["height"] / 2;

#     words = sorted(words, key=lambda w: w["vertical_center"])

#     rows = []
#     for w in words:
#         if rows:
#             row = rows[-1]
#             row_vcenter = sum(x["vertical_center"] for x in row) / len(row)
#             row_med_height = sorted(x["height"] for x in row)[len(row) // 2] 
#             tot = 0.5 * min(w["height"], row_med_height)

#             if abs(w["vertical_center"] - row_vcenter) <= tot:
#                 row.append(w)
#                 continue
#         rows.append([w])
    
#     return [sorted(r, key=lambda w: w["left"]) for r in rows]

# rows = group_rows(contents)
# row_texts = [" ".join(w["text"] for w in row) for row in rows]
# for idx, text in enumerate(row_texts, 1):
#     print(idx, text)

# llm_input = "\n".join(row_texts)
# print(llm_input)