/* Logradouros.js - Versão Integrada com Python Flask (Endereço Formatado) */

// Endereço do seu servidor Python (ajuste a porta se necessário)
const API_BASE = "http://127.0.0.1:5000";

// --- Referências aos Elementos ---
const home = document.getElementById('screen-home');
const form = document.getElementById('screen-form');
const confirm = document.getElementById('screen-confirm');
const faq = document.getElementById('screen-faq');

// --- Navegação entre Telas ---
function showScreen(el) {
    [home, form, confirm, faq].forEach(s => s.style.display = 'none');
    el.style.display = 'block';
    window.scrollTo(0, 0);
}

document.getElementById('cta-report').addEventListener('click', () => showScreen(form));
document.getElementById('start-complaint').addEventListener('click', () => showScreen(form));
document.getElementById('back-home').addEventListener('click', () => showScreen(home));
document.getElementById('new-report').addEventListener('click', () => {
    resetForm();
    showScreen(form);
});

document.getElementById('open-faq').addEventListener('click', () => showScreen(faq));
document.getElementById('link-faq').addEventListener('click', e => {
    e.preventDefault();
    showScreen(faq);
});
document.getElementById('link-terms').addEventListener('click', e => {
    e.preventDefault();
    alert('Termos de uso — exemplo.');
});
document.getElementById('cta-how').addEventListener('click', () => {
    alert('Exemplo: você descreve, envia foto opcional, escolhe localização.');
});

// --- FAQ Accordion ---
document.querySelectorAll('.acc-item').forEach(item => {
    item.querySelector('.acc-trigger').addEventListener('click', () => {
        const body = item.querySelector('.acc-body');
        body.classList.toggle('open');
    });
});

// --- Lógica da FOTO e Integração com Python (Extração de GPS para Endereço) ---
const photo = document.getElementById('photo');
const preview = document.getElementById('preview');
const locText = document.getElementById('location-text');

photo.addEventListener('change', async () => {
    preview.innerHTML = '';
    const file = photo.files[0];

    // 1. Mostrar Preview da imagem
    if (file) {
        const img = document.createElement('img');
        img.src = URL.createObjectURL(file);
        img.onload = () => URL.revokeObjectURL(img.src);
        preview.appendChild(img);

        // 2. INTEGRAÇÃO: Enviar para o Python extrair GPS e converter para Endereço
        if (locText.value === '') {
            const formData = new FormData();
            formData.append('photo', file);

            // Feedback visual que está carregando
            const originalPlaceholder = locText.placeholder;
            locText.placeholder = "Buscando e convertendo GPS para endereço...";
            
            try {
                const response = await fetch(`${API_BASE}/processar-imagem`, {
                    method: 'POST',
                    body: formData
                });

                const data = await response.json();
                
                locText.placeholder = originalPlaceholder; // Restaura o placeholder
                
                if (data.sucesso) {
                    // ⭐️ NOVO: Usa o endereço formatado retornado pelo Python
                    locText.value = data.localizacao_formatada; 
                    
                    // Efeito visual rápido para mostrar que atualizou
                    locText.style.borderColor = "var(--success)";
                    setTimeout(() => locText.style.borderColor = "", 2000);
                } else {
                    console.log("Info: " + data.erro);
                }
            } catch (err) {
                console.error("Erro ao conectar com API Python:", err);
                locText.placeholder = "Erro ao buscar GPS automático";
            }
        }
    }
});

// --- Geolocalização do Navegador (Botão "Localizar") ---
const btnLocate = document.getElementById('btn-locate');
btnLocate.addEventListener('click', () => {
    if (!navigator.geolocation) {
        alert('Geolocalização não suportada neste navegador.');
        return;
    }
    btnLocate.disabled = true;
    btnLocate.textContent = 'Localizando...';
    
    navigator.geolocation.getCurrentPosition(async pos => {
        const lat = pos.coords.latitude.toFixed(6);
        const lon = pos.coords.longitude.toFixed(6);
        
        // Em vez de Lat/Lon, envia para o Python converter para endereço
        const formData = new FormData();
        // O servidor Python espera um arquivo, mas podemos simular um dado simples para forçar a conversão.
        // O ideal é criar um novo endpoint '/reverse-geocode', mas vamos usar o existente para simplificar.
        // Como alternativa mais simples, setamos o valor direto (Lat, Lon) e o usuário pode editar.
        
        locText.value = lat + ', ' + lon;
        
        // --- Tenta Geocodificar no Frontend (Apenas Lat/Lon) ---
        // Se você quiser o endereço formatado AQUI, precisaria de uma nova chamada ao Python (ou usar uma API JS/Google Maps)
        
        btnLocate.disabled = false;
        btnLocate.textContent = 'Localizar';
    }, err => {
        alert('Não foi possível obter localização via navegador. Verifique permissões.');
        btnLocate.disabled = false;
        btnLocate.textContent = 'Localizar';
    });
});

// --- Envio do Formulário (Salvar no SQLite via Python) ---
const formEl = document.getElementById('complaint-form');
const codeEl = document.getElementById('complaint-code');

formEl.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Validação simples
    const cat = document.getElementById('category').value.trim();
    const desc = document.getElementById('description').value.trim();
    if (!cat || !desc) {
        alert('Por favor, preencha os campos obrigatórios (Categoria e Descrição).');
        return;
    }

    // Preparar dados
    // NOTA: Aqui enviamos a FOTO e o texto do campo LOCATION
    const data = new FormData();
    data.append('category', cat);
    data.append('description', desc);
    data.append('location', locText.value || '');
    if (photo.files[0]) data.append('photo', photo.files[0]);

    // UI Feedback
    const submitBtn = formEl.querySelector('button[type=submit]');
    const previousText = submitBtn.textContent;
    submitBtn.textContent = 'Enviando...';
    submitBtn.disabled = true;

    try {
        // Tenta enviar para o servidor Python para salvar no SQLite
        const response = await fetch(`${API_BASE}/salvar-denuncia`, {
            method: 'POST',
            body: data
        });

        if (!response.ok) throw new Error('Falha ao salvar no banco de dados.');

        // Gera código de protocolo visual
        const code = 'U-' + Date.now().toString(36).slice(-7).toUpperCase();
        codeEl.textContent = code;

        // Sucesso: vai para tela de confirmação
        submitBtn.textContent = previousText;
        submitBtn.disabled = false;
        showScreen(confirm);

    } catch (err) {
        alert(`Erro ao salvar a denúncia. O servidor (${API_BASE}) está rodando? Detalhe: ${err.message}`);
        
        submitBtn.textContent = previousText;
        submitBtn.disabled = false;
    }
});

function resetForm() {
    formEl.reset();
    preview.innerHTML = '';
    locText.value = '';
    locText.placeholder = "Endereço (ou use o localizador automático)";
}

// Fechar com ESC
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') showScreen(home);
});

// Inicia na Home
showScreen(home);