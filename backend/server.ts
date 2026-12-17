import app from "./src/app.ts"
const PORT = process.env.PORT || 5001;
app.listen(PORT , ()=>{
    console.log(`Server is Runn on http://localhost:${PORT}`)
})