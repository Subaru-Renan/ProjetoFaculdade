# 🌍 Search Countries — Persistência de Arquivos

App de busca/ordenação de países com backend Python (Flask) que persiste o dataset em disco nos formatos **JSON**, **CSV**, **Pickle** e **Struct binário**.

## Funcionalidades

- **Busca linear e binária** com visualização passo a passo
- **Salvar dataset**: grava em 4 formatos ao mesmo tempo (POST /api/salvar)
- **Modo offline**: carrega dados do disco sem chamar a API externa (GET /api/offline?fmt=json|csv|pickle|struct)
- **Painel comparativo**: tamanho em KB e tempo de leitura de cada formato (GET /api/comparar)
- **Inspeção texto vs hexdump**: cada card mostra o preview legível e os bytes brutos

## Formatos de arquivo

| Formato | Tipo   | Módulo Python           | Arquivo       |
|---------|--------|-------------------------|---------------|
| JSON    | Texto  | `json.dump / json.load` | `dados.json`  |
| CSV     | Texto  | `csv.DictWriter/Reader` | `dados.csv`   |
| Pickle  | Binário| `pickle.dump / load`    | `dados.pkl`   |
| Struct  | Binário| `struct.pack / unpack`  | `dados.bin`   |

## Comparativo de formatos (exemplo com ~250 países)

| Formato | Tamanho | Leitura | Legível |
|---------|---------|---------|---------|
| JSON    | ~120 KB | ~8 ms   | ✅ Sim  |
| CSV     | ~75 KB  | ~6 ms   | ✅ Sim  |
| Pickle  | ~90 KB  | ~2 ms   | ❌ Não  |
| Struct  | ~25 KB  | ~4 ms   | ❌ Não  |

**Conclusão**: JSON e CSV são portáveis e legíveis mas maiores. Struct é o menor e mais rápido para leitura sequencial pois usa registros de tamanho fixo. Pickle é conveniente para Python mas não é portável entre linguagens.

## Arquitetura

```
Frontend JS (React)
       | fetch
       v
Backend Python (Flask)
  GET  /api/countries    → busca da API externa
  POST /api/salvar       → grava dados.json / .csv / .pkl / .bin
  GET  /api/offline      → lê do arquivo (sem internet)
  GET  /api/comparar     → tamanho + tempo + preview + hexdump
  POST /api/search/linear
  POST /api/search/binary
```

## Rodando localmente

```bash
# Backend
cd backend
pip install -r requirements.txt
python app.py

# Frontend
cd frontend
npm install
npm start
```
