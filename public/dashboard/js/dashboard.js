(function () {
  'use strict';

  const REFRESH_INTERVAL_MS = 30000;
  const state = {
    courses: [],
    enrollments: [],
    indicators: null,
    loading: false,
    hasLoaded: false
  };

  const $ = id => document.getElementById(id);
  const numberBR = value => (Number(value) || 0).toLocaleString('pt-BR');
  const statusLabels = {
    ATIVA: 'Ativa',
    TRANCADA: 'Trancada',
    CANCELADA: 'Cancelada',
    SUSPENSA: 'Suspensa',
    CONCLUIDA: 'Concluída',
    Ativo: 'Ativo',
    Inativo: 'Inativo'
  };

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function courseId(value) {
    if (value && typeof value === 'object') return String(value._id || value.id || '');
    return value == null ? '' : String(value);
  }

  function getCourseName(enrollment, coursesById) {
    const reference = enrollment && enrollment.curso;
    if (reference && typeof reference === 'object' && (reference.nome || reference.name)) {
      return reference.nome || reference.name;
    }
    return coursesById.get(courseId(reference))?.nome || 'Curso não localizado';
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('pt-BR').format(date);
  }

  function getStatusClass(status) {
    const normalized = String(status || '').toLowerCase();
    if (normalized === 'ativo') return 'status-active';
    if (normalized === 'inativo') return 'status-inactive';
    if (normalized === 'ativa') return 'status-ativa';
    if (normalized === 'concluida') return 'status-concluida';
    if (normalized === 'trancada') return 'status-trancada';
    if (normalized === 'suspensa') return 'status-suspensa';
    if (normalized === 'cancelada') return 'status-cancelada';
    return '';
  }

  function statusPill(status) {
    const label = statusLabels[status] || status || 'Não informado';
    return `<span class="status-pill ${getStatusClass(status)}">${escapeHTML(label)}</span>`;
  }

  function setConnection(mode, detail) {
    const dot = $('connectionDot');
    const label = $('connectionLabel');
    const description = $('connectionDetail');
    if (!dot || !label || !description) return;

    dot.classList.toggle('is-online', mode === 'online');
    dot.classList.toggle('is-offline', mode === 'offline');
    label.textContent = mode === 'online' ? 'API conectada' : mode === 'offline' ? 'API indisponível' : 'Consultando API';
    description.textContent = detail || (mode === 'online' ? 'Dados recebidos' : 'Verificando servidor');
  }

  let toastTimer;
  function showToast(message) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 3200);
  }

  function setLoading(loading) {
    state.loading = loading;
    const button = $('refreshButton');
    if (!button) return;
    button.disabled = loading;
    button.classList.toggle('is-loading', loading);
    button.querySelector('span').textContent = loading ? 'Atualizando…' : 'Atualizar dados';
  }

  function calculateIndicators(payload) {
    const courses = state.courses;
    const enrollments = state.enrollments;
    const apiDashboard = payload || {};
    const apiCourses = apiDashboard.cursos || {};
    const apiEnrollments = apiDashboard.matriculas || {};

    const localCourseActive = courses.filter(course => course.status === 'Ativo').length;
    const localCourseInactive = courses.filter(course => course.status === 'Inativo').length;
    const localStatusCounts = {
      ATIVA: 0, TRANCADA: 0, CANCELADA: 0, SUSPENSA: 0, CONCLUIDA: 0
    };
    enrollments.forEach(enrollment => {
      const status = String(enrollment.status || '').toUpperCase();
      if (Object.prototype.hasOwnProperty.call(localStatusCounts, status)) localStatusCounts[status] += 1;
    });

    const apiStatusCounts = apiEnrollments.porStatus || {};
    const statusCounts = Object.fromEntries(Object.keys(localStatusCounts).map(status => {
      const apiValue = Number(apiStatusCounts[status]);
      return [status, Number.isFinite(apiValue) ? apiValue : localStatusCounts[status]];
    }));

    return {
      totalCourses: Number.isFinite(Number(apiCourses.total)) ? Number(apiCourses.total) : courses.length,
      activeCourses: Number.isFinite(Number(apiCourses.ativos)) ? Number(apiCourses.ativos) : localCourseActive,
      inactiveCourses: Number.isFinite(Number(apiCourses.inativos)) ? Number(apiCourses.inativos) : localCourseInactive,
      totalEnrollments: Number.isFinite(Number(apiEnrollments.total)) ? Number(apiEnrollments.total) : enrollments.length,
      statusCounts
    };
  }

  function renderMetrics(indicators) {
    $('totalCourses').textContent = numberBR(indicators.totalCourses);
    $('activeCourses').textContent = numberBR(indicators.activeCourses);
    $('totalEnrollments').textContent = numberBR(indicators.totalEnrollments);
    $('completedEnrollments').textContent = numberBR(indicators.statusCounts.CONCLUIDA);
    $('inactiveCourses').textContent = numberBR(indicators.inactiveCourses);

    const activeRatio = indicators.totalCourses > 0
      ? Math.round((indicators.activeCourses / indicators.totalCourses) * 100)
      : 0;
    const inactiveRatio = indicators.totalCourses > 0
      ? Math.round((indicators.inactiveCourses / indicators.totalCourses) * 100)
      : 0;
    $('activeCoursesNote').textContent = `${activeRatio}% do catálogo`;
    $('completionNote').textContent = indicators.totalEnrollments > 0
      ? `${Math.round((indicators.statusCounts.CONCLUIDA / indicators.totalEnrollments) * 100)}% das matrículas`
      : 'Matrículas finalizadas';
    $('activeTrack').style.width = `${Math.max(0, Math.min(100, activeRatio))}%`;
    $('activeShare').textContent = `${activeRatio}%`;
    $('inactiveShare').textContent = `${inactiveRatio}%`;
  }

  function buildCategoryRows() {
    const categories = new Map();
    state.courses.forEach(course => {
      const category = String(course.categoria || 'Sem categoria').trim() || 'Sem categoria';
      categories.set(category, (categories.get(category) || 0) + 1);
    });
    return [...categories.entries()].map(([label, quantity]) => ({ label, quantity }));
  }

  function buildMonthlyRows() {
    const now = new Date();
    const rows = [];
    const monthKeys = new Map();
    const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'short' });

    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = monthFormatter.format(date).replace('.', '');
      monthKeys.set(key, rows.length);
      rows.push({ label: label.charAt(0).toUpperCase() + label.slice(1), quantity: 0 });
    }

    state.enrollments.forEach(enrollment => {
      const value = enrollment.dataMatricula || enrollment.createdAt;
      if (!value) return;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const index = monthKeys.get(key);
      if (index !== undefined) rows[index].quantity += 1;
    });
    return rows;
  }

  function buildRanking() {
    const coursesById = new Map(state.courses.map(course => [String(course._id || course.id || ''), course]));
    const counts = new Map();

    state.enrollments.forEach(enrollment => {
      const id = courseId(enrollment.curso);
      if (id) counts.set(id, (counts.get(id) || 0) + 1);
    });

    return [...counts.entries()]
      .map(([id, quantity]) => ({ course: coursesById.get(id), quantity }))
      .filter(item => item.course)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
  }

  function renderRanking() {
    const list = $('rankingList');
    const empty = $('rankingEmpty');
    const ranking = buildRanking();
    list.replaceChildren();
    empty.hidden = ranking.length > 0;
    if (ranking.length === 0) return;

    const max = Math.max(...ranking.map(item => item.quantity), 1);
    ranking.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'ranking-item';
      const position = document.createElement('span');
      position.className = 'ranking-position';
      position.textContent = String(index + 1).padStart(2, '0');
      const name = document.createElement('span');
      name.className = 'ranking-name';
      name.title = item.course.nome || 'Curso sem nome';
      name.textContent = item.course.nome || 'Curso sem nome';
      const track = document.createElement('span');
      track.className = 'ranking-track';
      const fill = document.createElement('span');
      fill.className = 'ranking-fill';
      fill.style.display = 'block';
      fill.style.width = `${(item.quantity / max) * 100}%`;
      track.append(fill);
      const count = document.createElement('strong');
      count.className = 'ranking-count';
      count.textContent = numberBR(item.quantity);
      row.append(position, name, track, count);
      list.append(row);
    });
  }

  function renderCoursesTable() {
    const body = $('coursesTableBody');
    const search = $('courseSearch').value.trim().toLocaleLowerCase('pt-BR');
    const status = $('courseStatusFilter').value;
    const filtered = state.courses.filter(course => {
      const searchable = [course.nome, course.categoria, course.instrutor, course.descricao].join(' ').toLocaleLowerCase('pt-BR');
      return (!search || searchable.includes(search)) && (status === 'todos' || course.status === status);
    });
    $('coursesCount').textContent = `${numberBR(filtered.length)} ${filtered.length === 1 ? 'registro' : 'registros'}`;

    if (filtered.length === 0) {
      body.innerHTML = `<tr><td colspan="5" class="table-message">${state.courses.length ? 'Nenhum curso corresponde aos filtros.' : 'Nenhum curso foi retornado pela API.'}</td></tr>`;
      return;
    }

    body.innerHTML = filtered.map(course => `
      <tr>
        <td><span class="cell-primary">${escapeHTML(course.nome || 'Curso sem nome')}</span><span class="cell-secondary">${escapeHTML(course.descricao || '')}</span></td>
        <td>${escapeHTML(course.categoria || '—')}</td>
        <td>${escapeHTML(course.instrutor || '—')}</td>
        <td>${course.cargaHoraria == null ? '—' : `${escapeHTML(course.cargaHoraria)} h`}</td>
        <td>${statusPill(course.status)}</td>
      </tr>`).join('');
  }

  function renderEnrollmentsTable() {
    const body = $('enrollmentsTableBody');
    const search = $('enrollmentSearch').value.trim().toLocaleLowerCase('pt-BR');
    const status = $('enrollmentStatusFilter').value;
    const coursesById = new Map(state.courses.map(course => [String(course._id || course.id || ''), course]));
    const filtered = [...state.enrollments]
      .sort((a, b) => new Date(b.dataMatricula || b.createdAt || 0) - new Date(a.dataMatricula || a.createdAt || 0))
      .filter(enrollment => {
        const courseName = getCourseName(enrollment, coursesById);
        const searchable = [enrollment.nomeAluno, enrollment.emailAluno, courseName].join(' ').toLocaleLowerCase('pt-BR');
        return (!search || searchable.includes(search)) && (status === 'todos' || String(enrollment.status || '').toUpperCase() === status);
      });
    $('enrollmentsCount').textContent = `${numberBR(filtered.length)} ${filtered.length === 1 ? 'registro' : 'registros'}`;

    if (filtered.length === 0) {
      body.innerHTML = `<tr><td colspan="5" class="table-message">${state.enrollments.length ? 'Nenhuma matrícula corresponde aos filtros.' : 'Nenhuma matrícula foi retornada pela API.'}</td></tr>`;
      return;
    }

    body.innerHTML = filtered.map(enrollment => `
      <tr>
        <td><span class="cell-primary">${escapeHTML(enrollment.nomeAluno || 'Aluno sem nome')}</span></td>
        <td>${escapeHTML(enrollment.emailAluno || '—')}</td>
        <td>${escapeHTML(getCourseName(enrollment, coursesById))}</td>
        <td>${formatDate(enrollment.dataMatricula || enrollment.createdAt)}</td>
        <td>${statusPill(String(enrollment.status || '').toUpperCase())}</td>
      </tr>`).join('');
  }

  function renderAll() {
    state.indicators = calculateIndicators(state.indicators);
    renderMetrics(state.indicators);
    if (window.BinarioCharts) {
      window.BinarioCharts.renderCategoryChart(buildCategoryRows());
      window.BinarioCharts.renderStatusChart(state.indicators.statusCounts);
      window.BinarioCharts.renderTrendChart(buildMonthlyRows());
    }
    renderRanking();
    renderCoursesTable();
    renderEnrollmentsTable();
  }

  async function refreshData(manual) {
    if (state.loading) return;
    setLoading(true);
    setConnection('loading', 'Buscando cursos e matrículas');

    try {
      const payload = await window.BinarioAPI.loadDashboard();
      state.courses = payload.courses;
      state.enrollments = payload.enrollments;
      state.indicators = payload.dashboard;
      renderAll();
      state.hasLoaded = true;
      setConnection('online', `${numberBR(state.courses.length)} cursos · ${numberBR(state.enrollments.length)} matrículas`);
      $('lastUpdated').textContent = `Atualizado às ${new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date())}`;
      if (manual) showToast('Dados atualizados com sucesso.');

      if (!window.Chart) {
        showToast('Dados carregados, mas a biblioteca dos gráficos não foi encontrada.');
      }
    } catch (error) {
      setConnection('offline', 'Confira se a API está em execução');
      if (!state.hasLoaded) {
        $('coursesTableBody').innerHTML = `<tr><td colspan="5" class="table-message">Não foi possível carregar os cursos. ${escapeHTML(error.message)}</td></tr>`;
        $('enrollmentsTableBody').innerHTML = `<tr><td colspan="5" class="table-message">Não foi possível carregar as matrículas. Verifique a API.</td></tr>`;
      }
      showToast(`Falha ao atualizar: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  function setupNavigation() {
    const links = [...document.querySelectorAll('.nav-link')];
    links.forEach(link => link.addEventListener('click', () => {
      links.forEach(item => item.classList.toggle('is-active', item === link));
    }));

    if (!('IntersectionObserver' in window)) return;
    const sections = ['overview', 'courses', 'enrollments'].map(id => $(id)).filter(Boolean);
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      links.forEach(link => link.classList.toggle('is-active', link.getAttribute('href') === `#${visible.target.id}`));
    }, { rootMargin: '-20% 0px -65% 0px', threshold: [0, .2, .5] });
    sections.forEach(section => observer.observe(section));
  }

  function initialize() {
    $('refreshButton').addEventListener('click', () => refreshData(true));
    $('courseSearch').addEventListener('input', renderCoursesTable);
    $('courseStatusFilter').addEventListener('change', renderCoursesTable);
    $('enrollmentSearch').addEventListener('input', renderEnrollmentsTable);
    $('enrollmentStatusFilter').addEventListener('change', renderEnrollmentsTable);
    setupNavigation();
    refreshData(false);
    window.setInterval(() => refreshData(false), REFRESH_INTERVAL_MS);
  }

  document.addEventListener('DOMContentLoaded', initialize);
}());
