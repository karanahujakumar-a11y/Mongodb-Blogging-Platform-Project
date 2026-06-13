const express = require('express')
const { MongoClient, ObjectId } = require('mongodb')

const app = express()
const PORT = 3000
const uri = "mongodb://localhost:27017"
const client = new MongoClient(uri)

let db

async function connectDB() {
  await client.connect()
  db = client.db("dbproject")
  console.log("Connected to MongoDB")
}

app.use(express.static('public'))
app.use(express.json())

// GET all posts
app.get('/posts', async (req, res) => {
  const posts = await db.collection('posts').find({}).toArray()
  res.json(posts)
})

// SEARCH posts
app.get('/search', async (req, res) => {
  const keyword = req.query.q
  const results = await db.collection('posts').find(
    { $text: { $search: keyword } },
    { projection: { title: 1, tags: 1, views: 1, score: { $meta: "textScore" } } }
  ).sort({ score: { $meta: "textScore" } }).toArray()
  res.json(results)
})

// ANALYTICS - most viewed + engagement
app.get('/analytics', async (req, res) => {
  const data = await db.collection('posts').aggregate([
    {
      $lookup: {
        from: "comments",
        localField: "_id",
        foreignField: "postId",
        as: "postComments"
      }
    },
    {
      $addFields: {
        commentCount: { $size: "$postComments" },
        engagementScore: {
          $add: ["$views", { $multiply: [{ $size: "$postComments" }, 3] }]
        }
      }
    },
    {
      $project: { title: 1, views: 1, commentCount: 1, engagementScore: 1 }
    },
    { $sort: { engagementScore: -1 } }
  ]).toArray()
  res.json(data)
})

// CREATE a new post
app.post('/posts', async (req, res) => {
  const { title, content, tags, authorName } = req.body
  
  let user = await db.collection('users').findOne({ name: authorName })
  
  // If user doesn't exist, create them automatically
  if (!user) {
    const result = await db.collection('users').insertOne({
      name: authorName,
      email: authorName.toLowerCase().replace(' ', '') + "@gmail.com",
      password: "hashed000",
      createdAt: new Date()
    })
    user = { _id: result.insertedId }
  }

  const newPost = {
    title,
    content,
    tags: tags.split(',').map(t => t.trim()),
    authorId: user._id,
    views: 0,
    createdAt: new Date()
  }
  const result = await db.collection('posts').insertOne(newPost)
  res.json({ message: "Post created!", id: result.insertedId })
})

// UPDATE a post
app.put('/posts/:id', async (req, res) => {
  const { title, content, tags } = req.body
  await db.collection('posts').updateOne(
    { _id: new ObjectId(req.params.id) },
    { $set: { title, content, tags: tags.split(',').map(t => t.trim()) } }
  )
  res.json({ message: "Post updated!" })
})

// DELETE a post
app.delete('/posts/:id', async (req, res) => {
  await db.collection('posts').deleteOne({ _id: new ObjectId(req.params.id) })
  res.json({ message: "Post deleted!" })
})


connectDB().then(() => {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`))
})