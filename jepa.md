# **JEPA – learning how the world works**

so basically, most LLMs learn by predicting the next word in a sentence. they learn language patterns by guessing what comes next and comparing it with the actual word.

but the real world isn't just text. there are physical rules, movements and interactions that aren't necessarily explained through words. for example, if you push a cup off a table, it falls because of gravity.

this is where Yann LeCun's idea of **JEPA (Joint-Embedding Predictive Architecture)** comes in. the idea is to let AI learn about the world through images, videos and other forms of data.

### **embeddings and embedding space**

an encoder takes an input, like an image, and converts it into a list of numbers called an embedding.

think of embeddings as coordinates on a map. similar things should be closer together, while completely different things should be further apart.

for example, different pictures of dogs should have similar embeddings. basically, the model learns relationships between concepts instead of just comparing pixels.

### **why predicting pixels doesn't work that well**

one approach is to divide an image into patches, hide some of them and ask the model to reconstruct the missing parts.

but there can be thousands of possible ways to reconstruct something. take grass, for example. the model cannot know the exact position of every blade, so it might produce a blurry average.

so pixel-level accuracy doesn't necessarily mean the model understands what it's looking at.

### **making edited images agree**

another approach is to take one image, create two edited versions (crop, flip, change brightness etc.) and train the encoder to produce similar embeddings for both.

this teaches the model that two visually different images can still represent the same thing.

but there's a catch. we're deciding which changes the model should ignore. changing the colour of a banana, for example, might teach it to ignore colour even though colour helps identify whether it's ripe.

### **predicting hidden embeddings – I-JEPA**

this is where things get interesting.

instead of predicting missing pixels, JEPA tries to predict the embeddings of the missing parts.

- divide an image into patches and hide a large portion.
- the visible patches go through an encoder and become embeddings.
- a predictor uses those embeddings to predict the hidden embeddings.
- a separate target encoder processes the complete image and provides the actual embeddings.
- compare both predictions and calculate the error.

the model learns to predict meaningful information rather than reconstruct every single pixel.

the image-based implementation is called **I-JEPA**.

### **representation collapse**

there's one more problem. imagine the encoder starts giving exactly the same embedding for every image. the prediction error could become almost zero, but the model hasn't actually learned anything.

this is called representation collapse.

one way to prevent it is to keep embeddings spread out. I-JEPA also uses a separate target encoder whose weights slowly follow the main encoder instead of being directly updated through the prediction loss. this helps provide more stable learning targets.

**the main thing i understood:**

traditional image reconstruction asks: *what should the missing pixels look like?*

JEPA asks: *what should the missing information represent?*

that's the interesting shift. instead of focusing on recreating exactly what something looks like, the model focuses on learning meaningful representations of the world.

**source:** [YouTube – The AI That Can Learn Anything.](https://youtu.be/adL6_uu-MMY?si=Dp_GJXRtaIa-VN1g\&utm_source=chatgpt.com)
