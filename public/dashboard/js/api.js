(function () {
  'use strict';

  // Como o painel é servido pela própria API, a origem atual é o endereço padrão.
  // Para apontar para outro servidor, defina window.BINARIO_API_URL antes deste arquivo.
  const API_BASE = (window.BINARIO_API_URL || window.location.origin).replace(/\/$/, '');
  const REQUEST_TIMEOUT_MS = 12000;

  async function getJSON(path) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${API_BASE}${path}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
        cache: 'no-store'
      });

      const contentType = response.headers.get('content-type') || '';
      const body = contentType.includes('application/json')
        ? await response.json()
        : await response.text();

      if (!response.ok) {
        const detail = body && typeof body === 'object'
          ? (body.mensagem || body.erro || body.detalhe)
          : body;
        throw new Error(detail || `A API respondeu com HTTP ${response.status}.`);
      }

      if (!contentType.includes('application/json')) {
        throw new Error(`A resposta de ${path} não está em formato JSON.`);
      }

      return body;
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('A API demorou para responder. Verifique se o servidor está ativo.');
      }
      throw error;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  function expectArray(payload, endpoint) {
    if (!Array.isArray(payload)) {
      throw new Error(`O endpoint ${endpoint} não retornou uma lista JSON como esperado.`);
    }
    return payload;
  }

  window.BinarioAPI = Object.freeze({
    baseURL: API_BASE,
    async loadDashboard() {
      const [dashboardResult, coursesResult, enrollmentsResult] = await Promise.allSettled([
        getJSON('/api/v1/dashboard'),
        getJSON('/cursos'),
        getJSON('/matriculas')
      ]);

      // Os indicadores são complementares: se esse endpoint falhar, o painel
      // consegue calcular os totais a partir das listas de cursos e matrículas.
      if (coursesResult.status === 'rejected') throw coursesResult.reason;
      if (enrollmentsResult.status === 'rejected') throw enrollmentsResult.reason;

      const dashboardPayload = dashboardResult.status === 'fulfilled'
        ? dashboardResult.value
        : null;

      return {
        dashboard: dashboardPayload && dashboardPayload.dashboard
          ? dashboardPayload.dashboard
          : null,
        courses: expectArray(coursesResult.value, '/cursos'),
        enrollments: expectArray(enrollmentsResult.value, '/matriculas')
      };
    }
  });
}());
