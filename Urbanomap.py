# app.py
import os
import exifread
import sqlite3
from geopy.geocoders import Nominatim # Importação necessária para geocodificação
from flask import Flask, request, jsonify
from flask_cors import CORS

# --- Configuração do Servidor ---
app = Flask(__name__)
CORS(app) # Permite comunicação entre o seu HTML (frontend) e este servidor (backend)

# --- Funções do Localizador.py (Integradas) ---

def converter_coordenada(tags, ref_tag):
    """Converte a tag EXIF (Ratio) para graus decimais (float)."""
    try:
        valores = tags.values
        d = float(valores[0].num) / float(valores[0].den)
        m = float(valores[1].num) / float(valores[1].den)
        s = float(valores[2].num) / float(valores[2].den)
        
        decimal = d + (m / 60.0) + (s / 3600.0)

        # Verifica a referência ('S' ou 'W') para saber se é negativo
        if ref_tag.values[0].upper() in ['S', 'W']:
            decimal = -decimal
            
        return decimal
    except:
        return None

def extrair_lat_lon(stream_imagem):
    """Processa o stream de arquivo da imagem para extrair Lat/Lon."""
    try:
        # exifread.process_file pode ler diretamente do stream (request.files['photo'])
        tags = exifread.process_file(stream_imagem)

        if 'GPS GPSLatitude' in tags and 'GPS GPSLongitude' in tags:
            lat = converter_coordenada(tags['GPS GPSLatitude'], tags['GPS GPSLatitudeRef'])
            lon = converter_coordenada(tags['GPS GPSLongitude'], tags['GPS GPSLongitudeRef'])

            if lat is not None and lon is not None:
                return lat, lon
        
        print("Nenhum dado de GPS encontrado na imagem.")
        return None, None
    except Exception as e:
        print(f"Erro ao processar EXIF: {e}")
        return None, None

def obter_endereco(lat, lon):
    """Converte Lat/Lon em endereço usando Geocodificação Reversa (Nominatim)."""
    geolocator = Nominatim(user_agent="Urbanomap-Localizador")
    coordenadas = f"{lat}, {lon}"
    
    try:
        # language='pt' para tentar obter o endereço em Português
        location = geolocator.reverse(coordenadas, language='pt') 
        if location:
            return location.address
        else:
            return "Endereço não encontrado."
    except Exception as e:
        # Se falhar, retorna a Lat/Lon como fallback
        print(f"Erro ao buscar endereço: {e}")
        return f"{lat}, {lon}" 

# --- ROTAS DO SERVIDOR ---

@app.route('/processar-imagem', methods=['POST'])
def processar():
    """Recebe a imagem, extrai GPS, converte para endereço e retorna."""
    if 'photo' not in request.files:
        return jsonify({"sucesso": False, "erro": "Nenhuma imagem enviada"}), 400
    
    arquivo = request.files['photo']
    
    # 1. Extrai o GPS
    lat, lon = extrair_lat_lon(arquivo)
    
    if lat and lon:
        # 2. Converte para endereço formatado
        endereco = obter_endereco(lat, lon) 
        
        print(f"Endereço Encontrado: {endereco}") 

        return jsonify({
            "sucesso": True,
            "latitude": lat,
            "longitude": lon,
            "localizacao_formatada": endereco # O Frontend usará este campo
        })
    else:
        return jsonify({"sucesso": False, "erro": "GPS não encontrado na foto"})

@app.route('/salvar-denuncia', methods=['POST'])
def salvar_banco():
    """Recebe todos os dados do formulário e salva no SQLite."""
    dados = request.form
    categoria = dados.get('category')
    descricao = dados.get('description')
    localizacao = dados.get('location') # Pode ser Lat/Lon ou Endereço formatado

    try:
        conn = sqlite3.connect('denuncias.db')
        cursor = conn.cursor()
        # Cria a tabela se não existir
        cursor.execute('''CREATE TABLE IF NOT EXISTS denuncias 
                          (categoria TEXT, descricao TEXT, localizacao TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)''')
        cursor.execute("INSERT INTO denuncias (categoria, descricao, localizacao) VALUES (?, ?, ?)", (categoria, descricao, localizacao))
        conn.commit()
        conn.close()
        
        return jsonify({"sucesso": True, "mensagem": "Denúncia salva com sucesso!"})
    except Exception as e:
        print(f"Erro ao salvar no banco de dados: {e}")
        return jsonify({"sucesso": False, "mensagem": f"Erro interno ao salvar: {e}"}), 500


if __name__ == '__main__':
    # Execute este arquivo (app.py) e o servidor rodará em http://127.0.0.1:5000
    app.run(debug=True, port=5000)