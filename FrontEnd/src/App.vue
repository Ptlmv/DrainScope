<template>
    <Layout />
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import Layout from './compenents/Layout.vue'

onMounted(() => {
    // 禁止右键菜单
    window.addEventListener('contextmenu', (e) => {
        e.preventDefault();
    });
})
</script>

<style>
body {
    margin: 0;
    /* 取消外边距 */
    padding: 0;
    /* 取消内边距 */
    height: 100vh;
}
</style>