<template>
  <div style="padding: 40px; text-align: center;">
    <h1>安全设置页面 - 测试版本</h1>
    <p>如果你能看到这个页面，说明路由配置正确！</p>
    <el-button type="primary" @click="goBack">返回个人中心</el-button>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()

const goBack = () => {
  router.push('/user/personal-center')
}
</script>
