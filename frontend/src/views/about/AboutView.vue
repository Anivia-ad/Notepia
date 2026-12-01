<script setup lang="ts">
import { ArrowLeft } from '@element-plus/icons-vue'
import { useRouter } from 'vue-router'

interface TeamMember {
  studentId: string
  name: string
  role: string
}

const router = useRouter()

const GROUP_INFO = {
  groupName: '码头牛批',
  projectName: 'Notepia · 校园 Markdown 笔记共享社区',
  courseName: '项目开发实训2',
  college: '广州南方学院 · 工学院',
  advisor: '龙伟麟',
  summary:
    '围绕高校课程学习资料沉淀与协同需求，构建集课程导航、Markdown 创作与本地导入、评论讨论、内容安全合规及多端联动于一体的轻量社区系统。',
}

const TEAM_MEMBERS: TeamMember[] = [
  {
    studentId: '2320118097',
    name: '卢嘉亮',
    role: '组长',
  },
  {
    studentId: '2320118107',
    name: '郑泽森',
    role: '成员',
  },
  {
    studentId: '2320118116',
    name: '陈炜明',
    role: '成员',
  },
]

function handleBack() {
  if (window.history.length > 1) {
    router.back()
    return
  }
  void router.push('/courses')
}
</script>

<template>
  <main class="about-page">
    <div class="about-container">
      <div class="about-topbar">
        <button class="back-btn" type="button" @click="handleBack">
          <el-icon aria-hidden="true">
            <ArrowLeft />
          </el-icon>
          <span>返回课程广场</span>
        </button>
        <span class="about-badge">关于我们</span>
      </div>

      <section class="hero-card" aria-labelledby="about-project-title">
        <p class="hero-kicker">{{ GROUP_INFO.college }} · {{ GROUP_INFO.courseName }}</p>
        <h1 id="about-project-title" class="hero-title">{{ GROUP_INFO.projectName }}</h1>
        <p class="hero-summary">{{ GROUP_INFO.summary }}</p>

        <dl class="meta-grid">
          <div class="meta-item">
            <dt>小组名称</dt>
            <dd>{{ GROUP_INFO.groupName }}</dd>
          </div>
          <div class="meta-item">
            <dt>指导教师</dt>
            <dd>{{ GROUP_INFO.advisor }}</dd>
          </div>
          <div class="meta-item">
            <dt>团队规模</dt>
            <dd>{{ TEAM_MEMBERS.length }} 位成员</dd>
          </div>
        </dl>
      </section>

      <section class="members-section" aria-labelledby="members-heading">
        <div class="section-head">
          <h2 id="members-heading" class="section-title">小组全体成员</h2>
          <p class="section-subtitle">「{{ GROUP_INFO.groupName }}」项目研发成员名单</p>
        </div>

        <ul class="members-grid">
          <li v-for="member in TEAM_MEMBERS" :key="member.studentId" class="member-card">
            <div class="member-header">
              <div class="member-avatar" aria-hidden="true">
                {{ member.name.slice(0, 1) }}
              </div>
              <div class="member-identity">
                <div class="member-name-row">
                  <strong class="member-name">{{ member.name }}</strong>
                  <span class="member-id">{{ member.studentId }}</span>
                </div>
                <span class="member-role">{{ member.role }}</span>
              </div>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>

<style scoped>
.about-page {
  padding: 24px 20px 56px;
}

.about-container {
  max-width: 960px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.about-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-md);
  background: var(--app-surface);
  color: var(--app-text);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color 160ms var(--ease-out),
    color 160ms var(--ease-out),
    background-color 160ms var(--ease-out);
}

.back-btn:hover {
  border-color: var(--app-brand);
  background: var(--app-brand-soft);
  color: var(--app-brand);
}

.about-badge {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 12px;
  border-radius: var(--radius-full);
  background: var(--app-brand-soft);
  color: var(--app-brand);
  font-size: 13px;
  font-weight: 600;
}

.hero-card {
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  background: var(--app-surface);
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hero-kicker {
  margin: 0;
  color: var(--app-brand);
  font-size: 13px;
  font-weight: 600;
}

.hero-title {
  margin: 0;
  color: var(--app-heading);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.3;
}

.hero-summary {
  margin: 0;
  color: var(--app-subtle);
  font-size: 15px;
  line-height: 1.7;
}

.meta-grid {
  margin: 8px 0 0;
  padding-top: 16px;
  border-top: 1px solid var(--app-border-soft);
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.meta-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.meta-item dt {
  color: var(--app-muted);
  font-size: 12px;
}

.meta-item dd {
  margin: 0;
  color: var(--app-heading);
  font-size: 15px;
  font-weight: 600;
}

.members-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.section-title {
  margin: 0;
  color: var(--app-heading);
  font-size: 20px;
  font-weight: 700;
}

.section-subtitle {
  margin: 0;
  color: var(--app-muted);
  font-size: 13px;
}

.members-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.member-card {
  border: 1px solid var(--app-border);
  border-radius: var(--radius-lg);
  background: var(--app-surface);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.member-header {
  display: flex;
  align-items: center;
  gap: 12px;
}

.member-avatar {
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-full);
  background: var(--app-brand-fill);
  color: var(--app-on-brand);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
  font-weight: 700;
}

.member-identity {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.member-name-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.member-name {
  color: var(--app-heading);
  font-size: 17px;
  font-weight: 700;
}

.member-id {
  color: var(--app-muted);
  font-family: var(--font-mono);
  font-size: 12px;
}

.member-role {
  color: var(--app-brand);
  font-size: 13px;
  font-weight: 600;
}

@media (max-width: 767px) {
  .about-page {
    padding: 16px 14px 40px;
  }

  .hero-card {
    padding: 18px;
  }

  .hero-title {
    font-size: 20px;
  }

  .meta-grid {
    grid-template-columns: 1fr;
    gap: 10px;
  }

  .members-grid {
    grid-template-columns: 1fr;
  }
}
</style>
