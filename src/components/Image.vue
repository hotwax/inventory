<template>
  <img v-if="imageUrl" :src="imageUrl" data-testid="image-component">
  <ion-skeleton-text v-else animated data-testid="image-skeleton" />
</template>

<script lang="ts">
import { logger } from "@common";
import { IonSkeletonText } from "@ionic/vue";
import { defineComponent } from "vue";
import defaultImageUrl from "@/assets/images/defaultImage.png";

export default defineComponent({
  name: "ProductImage",
  components: {
    IonSkeletonText,
  },
  props: { src: { type: String, default: "" } },
  data() {
    return {
      resourceUrl: "",
      imageUrl: "",
    };
  },
  created() {
    if(import.meta.env.VITE_RESOURCE_URL) {
      this.resourceUrl = import.meta.env.VITE_RESOURCE_URL;
    }
  },
  mounted() {
    this.setImageUrl();
  },
  updated() {
    this.setImageUrl();
  },
  methods: {
    checkIfImageExists(src: string) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          resolve(true);
        };
        img.onerror = () => {
          reject(false);
        };
        img.src = src;
      });
    },
    setImageUrl() {
      if(!this.src) {
        this.imageUrl = defaultImageUrl;

        return;
      }

      if(this.src.indexOf("assets/") != -1) {
        this.imageUrl = this.src;
      } else if(this.src.startsWith("http")) {
        this.checkIfImageExists(this.src).then(() => {
          this.imageUrl = this.src;
        }).catch(() => {
          this.imageUrl = defaultImageUrl;
          logger.error("Image doesn't exist");
        });
      } else {
        const imageUrl = this.resourceUrl.concat(this.src);
        this.checkIfImageExists(imageUrl).then(() => {
          this.imageUrl = imageUrl;
        }).catch(() => {
          this.imageUrl = defaultImageUrl;
          logger.error("Image doesn't exist");
        });
      }
    },
  },
});
</script>
